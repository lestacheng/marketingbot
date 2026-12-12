type ThumbAsset = {
  id: string;
  playable?: boolean;
};

/**
 * Shows a stored image, or the first frame of a real video clip.
 * Demo clips are still artwork, so they stay as images.
 */
export function MediaThumb({ asset, className }: { asset: ThumbAsset; className?: string }) {
  const src = `/api/media/${asset.id}`;
  if (asset.playable) {
    return <video className={className} src={`${src}#t=0.1`} muted playsInline preload="metadata" />;
  }
  return <img className={className} src={src} alt="" />;
}
