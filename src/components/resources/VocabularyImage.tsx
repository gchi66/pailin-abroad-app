import { Image, type ImageProps } from 'expo-image';

import { env } from '@/src/config/env';

type VocabularyImageProps = Omit<ImageProps, 'source'> & { imageKey: string };

export function VocabularyImage({ imageKey, ...props }: VocabularyImageProps) {
  const base = env.apiBaseUrl.trim().replace(/\/+$/, '');
  if (!base || !imageKey) return null;
  const uri = `${base}/api/vocabulary/images/${encodeURIComponent(imageKey)}`;
  return <Image contentFit="contain" cachePolicy="disk" recyclingKey={imageKey} {...props} source={{ uri }} />;
}
