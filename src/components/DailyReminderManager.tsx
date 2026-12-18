import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { useAppSession } from '@/src/context/app-session-context';
import { useDebutPromoCampaign } from '@/src/context/debut-promo-campaign-context';
import { useUiLanguage } from '@/src/context/ui-language-context';
import { cancelLegacyDailyReminders } from '@/src/lib/legacy-daily-reminders';
import { queueLessonLibraryPreview } from '@/src/lib/lesson-library-selection';
import { registerForPushNotifications } from '@/src/lib/push-registration';
import { flushPendingPushDeactivation, setPushNotificationLanguage } from '@/src/lib/push-device-sync';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const trigger = notification.request.trigger;
    const isPush = Boolean(trigger && 'type' in trigger && trigger.type === 'push');
    return {
      shouldPlaySound: isPush,
      shouldSetBadge: false,
      shouldShowBanner: isPush,
      shouldShowList: isPush,
    };
  },
});

const refreshPushRegistration = () => {
  void registerForPushNotifications().catch((error) => {
    console.warn('[push-registration] failed', error);
  });
};

export function DailyReminderManager() {
  const router = useRouter();
  const {
    hasCompletedOnboarding,
    hasMembership,
    isGuestMode,
    isLoading,
    user,
  } = useAppSession();
  const { beginBlockingPrompt } = useDebutPromoCampaign();
  const { uiLanguage } = useUiLanguage();
  const promptStarted = useRef(false);
  const hasMembershipRef = useRef(hasMembership);

  useEffect(() => {
    hasMembershipRef.current = hasMembership;
  }, [hasMembership]);

  useEffect(() => {
    setPushNotificationLanguage(uiLanguage);
    if (!isLoading) refreshPushRegistration();
  }, [uiLanguage, isLoading, user?.id]);

  useEffect(() => {
    const openNotification = (response: Notifications.NotificationResponse) => {
      const data = response.notification.request.content.data;
      const destination = data?.destination;
      const legacyLessonMatch =
        typeof destination === 'string' ? destination.match(/^\/lessons\/([^/?#]+)$/) : null;
      const lessonId =
        typeof data?.lessonId === 'string' && data.lessonId.trim()
          ? data.lessonId.trim()
          : legacyLessonMatch?.[1];

      if (lessonId) {
        const libraryRoute =
          data?.libraryRoute === 'library' || data?.libraryRoute === 'free-library'
            ? data.libraryRoute
            : hasMembershipRef.current
              ? 'library'
              : 'free-library';
        queueLessonLibraryPreview(lessonId);
        router.dismissAll();
        router.navigate(
          libraryRoute === 'library'
            ? '/(tabs)/lessons/library'
            : '/(tabs)/lessons/free-library',
        );
        return;
      }

      if (typeof destination === 'string' && destination.startsWith('/')) {
        router.push(destination as never);
      }
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(openNotification);
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        openNotification(response);
        void Notifications.clearLastNotificationResponseAsync();
      }
    });
    return () => subscription.remove();
  }, [router]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    refreshPushRegistration();
    const pushTokenSubscription = Notifications.addPushTokenListener(refreshPushRegistration);

    const refreshReminder = () => {
      void flushPendingPushDeactivation().catch(() => {
        console.warn('[push-registration] logout cleanup pending');
      });
      refreshPushRegistration();
      void cancelLegacyDailyReminders().catch((error) => {
        console.warn('[notifications] legacy reminder cleanup failed', error);
      });
    };

    refreshReminder();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshReminder();
      }
    });

    return () => {
      subscription.remove();
      pushTokenSubscription.remove();
    };
  }, []);

  useEffect(() => {
    const isEligible =
      !isLoading &&
      (hasCompletedOnboarding || isGuestMode);
    if (Platform.OS === 'web' || !isEligible) {
      return;
    }

    let isCancelled = false;

    void (async () => {
      const permissions = await Notifications.getPermissionsAsync();
      if (
        permissions.granted ||
        permissions.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
      ) {
        refreshPushRegistration();
        return;
      }

      if (!permissions.canAskAgain || isCancelled || promptStarted.current) {
        return;
      }

      promptStarted.current = true;
      const releaseBlockingPrompt = beginBlockingPrompt();
      try {
        await registerForPushNotifications(true);
      } finally {
        releaseBlockingPrompt();
      }
    })().catch((error) => {
      console.warn('[push-registration] permission setup failed', error);
    });

    return () => {
      isCancelled = true;
    };
  }, [
    beginBlockingPrompt,
    hasCompletedOnboarding,
    isGuestMode,
    isLoading,
    uiLanguage,
  ]);

  return null;
}
