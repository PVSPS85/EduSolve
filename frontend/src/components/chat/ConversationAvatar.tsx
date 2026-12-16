import React from 'react';

const AVATAR_PALETTE = [
  'bg-[#14334A] text-white',
  'bg-[#1E5B63] text-white',
  'bg-[#6B4E2E] text-white',
  'bg-[#2E5A44] text-white',
  'bg-[#4A3F6B] text-white',
  'bg-[#7A3E48] text-white',
  'bg-[#2B4C7E] text-white',
  'bg-[#5B5233] text-white',
];

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && w !== '&');
  if (words.length === 0) return 'NP';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

interface ConversationAvatarProps {
  src?: string;
  name: string;
  seedKey?: string;
  sizeClass?: string;
  textClass?: string;
}

export default function ConversationAvatar({
  src,
  name,
  seedKey,
  sizeClass = 'w-12 h-12',
  textClass = 'text-sm',
}: ConversationAvatarProps) {
  if (src && src.trim().length > 0) {
    return (
      <img
        src={src}
        alt={name}
        className={`${sizeClass} rounded-2xl object-cover border border-[#E5E7EB] shadow-2xs`}
      />
    );
  }

  const colorClass = AVATAR_PALETTE[hashSeed(seedKey || name) % AVATAR_PALETTE.length];
  return (
    <div
      aria-label={name}
      className={`${sizeClass} rounded-2xl ${colorClass} font-extrabold ${textClass} flex items-center justify-center border border-black/10 shadow-2xs select-none`}
    >
      {getInitials(name)}
    </div>
  );
}
