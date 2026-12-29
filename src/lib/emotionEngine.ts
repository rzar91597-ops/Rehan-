export type JarvisEmotionId =
  | 'laughing'
  | 'happy'
  | 'sad'
  | 'caring'
  | 'excited'
  | 'proud'
  | 'playful'
  | 'concerned'
  | 'calm';

export interface JarvisEmotionMeta {
  id: JarvisEmotionId;
  label: string;
  ringStroke: string;
  secondaryStroke: string;
  glowShadow: string;
  badgeClass: string;
  ttsStyle: string;
}

export const EMOTION_META: Record<JarvisEmotionId, JarvisEmotionMeta> = {
  laughing: {
    id: 'laughing',
    label: 'Hasi · Laughing',
    ringStroke: '#FCD34D',
    secondaryStroke: '#F59E0B',
    glowShadow: '0 0 38px rgba(251,191,36,0.42)',
    badgeClass: 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300',
    ttsStyle: 'Warm, cheerful, genuinely laughing with light chuckles and upbeat playful energy',
  },
  happy: {
    id: 'happy',
    label: 'Khush · Joyful',
    ringStroke: '#34D399',
    secondaryStroke: '#10B981',
    glowShadow: '0 0 34px rgba(52,211,153,0.38)',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    ttsStyle: 'Warm, smiling, joyful and genuinely happy',
  },
  excited: {
    id: 'excited',
    label: 'Excited · Josh',
    ringStroke: '#22D3EE',
    secondaryStroke: '#0EA5E9',
    glowShadow: '0 0 40px rgba(34,211,238,0.45)',
    badgeClass: 'border-cyan-500/35 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
    ttsStyle: 'Energetic, enthusiastic, bright and excited',
  },
  proud: {
    id: 'proud',
    label: 'Proud · Shabash',
    ringStroke: '#FBBF24',
    secondaryStroke: '#D97706',
    glowShadow: '0 0 36px rgba(251,191,36,0.4)',
    badgeClass: 'border-yellow-500/35 bg-yellow-500/12 text-yellow-700 dark:text-yellow-300',
    ttsStyle: 'Proud, warm, encouraging and genuinely celebratory',
  },
  sad: {
    id: 'sad',
    label: 'Hamdardi · Empathy',
    ringStroke: '#818CF8',
    secondaryStroke: '#6366F1',
    glowShadow: '0 0 34px rgba(129,140,248,0.35)',
    badgeClass: 'border-indigo-500/35 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
    ttsStyle: 'Gentle, deeply empathetic, soft, slow and comforting',
  },
  caring: {
    id: 'caring',
    label: 'Apnapan · Caring',
    ringStroke: '#FB7185',
    secondaryStroke: '#F43F5E',
    glowShadow: '0 0 34px rgba(251,113,133,0.34)',
    badgeClass: 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    ttsStyle: 'Affectionate, reassuring, soft, calm and caring like a close friend',
  },
  playful: {
    id: 'playful',
    label: 'Masti · Playful',
    ringStroke: '#C084FC',
    secondaryStroke: '#A855F7',
    glowShadow: '0 0 34px rgba(192,132,252,0.35)',
    badgeClass: 'border-purple-500/35 bg-purple-500/12 text-purple-700 dark:text-purple-300',
    ttsStyle: 'Lighthearted, witty, smiling and friendly with subtle humor',
  },
  concerned: {
    id: 'concerned',
    label: 'Fikar · Careful',
    ringStroke: '#FB923C',
    secondaryStroke: '#F97316',
    glowShadow: '0 0 34px rgba(251,146,60,0.38)',
    badgeClass: 'border-orange-500/35 bg-orange-500/12 text-orange-700 dark:text-orange-300',
    ttsStyle: 'Calm, serious, caring and gently protective',
  },
  calm: {
    id: 'calm',
    label: 'Calm',
    ringStroke: '#67E8F9',
    secondaryStroke: '#22D3EE',
    glowShadow: '0 0 32px rgba(34,211,238,0.28)',
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    ttsStyle: 'Warm, clear, natural personal assistant',
  },
};

export function detectEmotionFromText(rawText: string): JarvisEmotionMeta {
  const t = (rawText || '').toLowerCase();
  if (!t) return EMOTION_META.calm;

  if (/\b(haha+|hehe+|hahaha|lol|rofl|hasi|has raha|has rahi|lotpot|mazak|chutkula|funny|😂|🤣|😄)\b/.test(t)) {
    return EMOTION_META.laughing;
  }
  if (/\b(sorry to hear|dukh|afsos|udas|heartbreak|dil toot|tanha|akela|ro raha|rona|grieve|sad|hurt|loss|miss you|bura laga|🥺|😢|💔|😞)\b/.test(t)) {
    return EMOTION_META.sad;
  }
  if (/\b(shabash|proud of you|garv|kamaal|badhai|congrat|well done|jeete|jeet|champion|brilliant|nailed it|👏|🏆|🌟)\b/.test(t)) {
    return EMOTION_META.proud;
  }
  if (/\b(scam|fraud|danger|emergency|savdhan|khatra|urgent|warning|avoid|careful|112|108|1930|fikar|galti mat|⚠️|🚨)\b/.test(t)) {
    return EMOTION_META.concerned;
  }
  if (/\b(main hoon na|dhyan rakh|aaram kar|paani pi|tension mat|thak gaye|sleep well|take care|saath hoon|chinta mat|don't worry|i'm here|warm hug|🤗|❤️|💙)\b/.test(t)) {
    return EMOTION_META.caring;
  }
  if (/\b(arre wah|balle|yay+|awesome|amazing|superb|zabardast|dhamaka|bohot badhiya|jashn|party|excited|🔥|🎉|✨)\b/.test(t)) {
    return EMOTION_META.excited;
  }
  if (/\b(khush|khushi|muskur|smile|happy|glad|sweet|pyara|mast|good news|accha laga|badiya|😊|😁|🥳)\b/.test(t)) {
    return EMOTION_META.happy;
  }
  if (/\b(yaar|chill|arre|naughty|tease|masti|mazaa|wink|bhai|😜|😉|😎|😏)\b/.test(t)) {
    return EMOTION_META.playful;
  }
  return EMOTION_META.calm;
}
