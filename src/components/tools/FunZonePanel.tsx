import React, { useState } from 'react';
import {
  Copy,
  Gamepad2,
  Laugh,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
} from 'lucide-react';

interface FunZonePanelProps {
  onSpeak: (text: string) => void;
}

type Cell = 'X' | 'O' | null;

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Cell[]): 'X' | 'O' | 'draw' | null {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  if (board.every(Boolean)) return 'draw';
  return null;
}

function findSmartMove(board: Cell[]): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (!empty.length) return -1;
  // 1. Try winning move
  for (const i of empty) {
    const test = [...board];
    test[i] = 'O';
    if (checkWinner(test) === 'O') return i;
  }
  // 2. Block player win
  for (const i of empty) {
    const test = [...board];
    test[i] = 'X';
    if (checkWinner(test) === 'X') return i;
  }
  // 3. Center, then corners, then random
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length) return corners[Math.floor(Math.random() * corners.length)];
  return empty[Math.floor(Math.random() * empty.length)];
}

const DECK_ITEMS: { kind: 'Joke' | 'Shayari' | 'Paheli'; text: string; answer?: string }[] = [
  {
    kind: 'Joke',
    text: 'Teacher: "Batao, agar tumhara dost aur paisa dono pade hon to kya uthaoge?" Student: "Paisa!" Teacher: "Sharam karo, main hota to dost uthata." Student: "Sir, jiske paas jo nahi hota wahi uthata hai!" 😂',
  },
  {
    kind: 'Shayari',
    text: 'Waqt se lad kar jo naseeb badal de,\nInsaan wahi jo apni taqdeer badal de.\nKal kya hoga kabhi mat socho,\nKya pata kal waqt khud apni tasveer badal de. ✨',
  },
  {
    kind: 'Paheli',
    text: 'Aisi kaunsi cheez hai jo jitni zyada badhti hai, utni hi kam dikhai deti hai?',
    answer: 'Andhera! (Darkness) 😄',
  },
  {
    kind: 'Joke',
    text: 'Biwi: "Suno ji, mujhe shopping ke liye 5000 chahiye." Pati: "Aree, pyaar se maangogi to jaan bhi haazir hai!" Biwi: "Pyaar se hi maang rahi hoon, 5000 dedo!" Pati: "Chalo... jaan le lo par paise mat maango!" 🤣',
  },
  {
    kind: 'Shayari',
    text: 'Har subah ek naya mauka laati hai,\nHimmat rakho to mushkil bhi muskuraati hai.\nGir kar uthna hi asli jeet hai dost,\nKyunki koshish karne walon ki haar nahi hoti. 🌟',
  },
  {
    kind: 'Paheli',
    text: 'Bina pankh ke udta hai, bina gale ke gaata hai, batao kya?',
    answer: 'Hawa (Wind) ya Badal! 🌬️',
  },
  {
    kind: 'Joke',
    text: 'Doctor: "Subah-sham exercise kiya karo." Patient: "Sir roz karta hoon!" Doctor: "Kya?" Patient: "Subah alarm band karke karwat badalta hoon, sham ko office se ghar bhaagta hoon!" 😂',
  },
  {
    kind: 'Shayari',
    text: 'Muskurana to har kisi ko aata hai,\nKoi gam chhupa kar muskurata hai.\nPar asli sukoon tab milta hai,\nJab koi apna dil se hasa deta hai. 💙',
  },
  {
    kind: 'Paheli',
    text: 'Jiske paas daant hote hain par woh kaat nahi sakta, woh kya hai?',
    answer: 'Kanghi (Comb)! 🪮',
  },
];

const QUIZ_ITEMS = [
  {
    q: 'India ka National Sport kaunsa officially maana jata hai?',
    options: ['Cricket', 'Hockey', 'Koi official nahi', 'Kabaddi'],
    correct: 2,
    explain: 'Ministry of Youth Affairs ke mutabik India me kisi bhi ek khel ko officially National Sport declare nahi kiya gaya hai.',
  },
  {
    q: 'Duniya ka sabse tez ghoomne wala planet kaunsa hai?',
    options: ['Earth', 'Mars', 'Jupiter', 'Mercury'],
    correct: 2,
    explain: 'Jupiter sirf kareeb 10 ghante me apna ek chakkar poora kar leta hai!',
  },
  {
    q: 'ISRO ka Chandrayaan-3 Moon ke kis hisse par land hua tha?',
    options: ['North Pole', 'South Pole', 'Equator', 'Far Side'],
    correct: 1,
    explain: 'Chandrayaan-3 ne August 2023 me Moon ke South Pole par land karke itihas racha!',
  },
  {
    q: 'Human body ka sabse bada organ kaunsa hai?',
    options: ['Heart', 'Liver', 'Brain', 'Skin'],
    correct: 3,
    explain: 'Skin (twacha) poore shareer ko cover karti hai aur sabse bada organ hai.',
  },
];

export function FunZonePanel({ onSpeak }: FunZonePanelProps) {
  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null));
  const [winner, setWinner] = useState<'X' | 'O' | 'draw' | null>(null);
  const [score, setScore] = useState({ you: 0, jarvis: 0, draw: 0 });
  const [jarvisMood, setJarvisMood] = useState('Ready ho? Pehli chaal aapki! 😎');

  const [deckIdx, setDeckIdx] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [copied, setCopied] = useState(false);

  const [quizIdx, setQuizIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);

  const handleCellClick = (idx: number) => {
    if (board[idx] || winner) return;
    const next = [...board];
    next[idx] = 'X';
    const res1 = checkWinner(next);
    if (res1) {
      setBoard(next);
      setWinner(res1);
      if (res1 === 'X') {
        setScore((s) => ({ ...s, you: s.you + 1 }));
        setJarvisMood('Oho! Aap jeet gaye! Mujhe thoda dukh hua 😢 par maza aaya!');
      } else {
        setScore((s) => ({ ...s, draw: s.draw + 1 }));
        setJarvisMood('Barabari! Dono dimaag tez hain 🤝');
      }
      return;
    }
    const aiIdx = findSmartMove(next);
    if (aiIdx >= 0) next[aiIdx] = 'O';
    const res2 = checkWinner(next);
    setBoard(next);
    if (res2) {
      setWinner(res2);
      if (res2 === 'O') {
        setScore((s) => ({ ...s, jarvis: s.jarvis + 1 }));
        setJarvisMood('Hahaha! Main jeet gaya! 😂 Ek aur round?');
      } else {
        setScore((s) => ({ ...s, draw: s.draw + 1 }));
        setJarvisMood('Draw ho gaya! Achha khela aapne 😄');
      }
    } else {
      setJarvisMood('Hmm... ab aapki chaal! Soch samajh kar chalna 😏');
    }
  };

  const resetGame = () => {
    setBoard(Array(9).fill(null));
    setWinner(null);
    setJarvisMood('Naya match shuru! Best of luck 😄');
  };

  const currentDeck = DECK_ITEMS[deckIdx];
  const currentQuiz = QUIZ_ITEMS[quizIdx];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Tic-Tac-Toe vs Jarvis */}
      <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-sky-500" />
            <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
              Tic-Tac-Toe vs Jarvis
            </h3>
          </div>
          <button
            type="button"
            onClick={resetGame}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-500/25 text-xs text-sky-600 dark:text-sky-300"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
            <div className="text-emerald-700 dark:text-emerald-300">Aap (X)</div>
            <div className="font-display font-bold text-lg tabular-nums">{score.you}</div>
          </div>
          <div className="p-2 rounded-xl bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/10">
            <div className="text-zinc-500">Draw</div>
            <div className="font-display font-bold text-lg tabular-nums">{score.draw}</div>
          </div>
          <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-500/25">
            <div className="text-sky-700 dark:text-sky-300">Jarvis (O)</div>
            <div className="font-display font-bold text-lg tabular-nums">{score.jarvis}</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 max-w-[260px] mx-auto">
          {board.map((cell, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleCellClick(i)}
              className="aspect-square rounded-2xl border border-zinc-200 dark:border-sky-500/25 bg-zinc-50 dark:bg-[#060B14] hover:border-sky-400 text-3xl font-display font-bold flex items-center justify-center transition-colors"
            >
              <span className={cell === 'X' ? 'text-emerald-500' : 'text-sky-400'}>
                {cell}
              </span>
            </button>
          ))}
        </div>

        <div className="text-center text-xs font-medium text-sky-700 dark:text-sky-200 bg-sky-500/10 border border-sky-500/20 rounded-xl py-2 px-3">
          {jarvisMood}
        </div>
      </div>

      {/* Jokes, Shayari, Paheli + Quick Quiz */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Laugh className="w-4 h-4 text-amber-500" />
              <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
                {currentDeck.kind} Deck
              </h3>
            </div>
            <span className="text-[11px] text-zinc-500">
              {deckIdx + 1} / {DECK_ITEMS.length}
            </span>
          </div>

          <p className="text-sm text-zinc-800 dark:text-zinc-100 whitespace-pre-line leading-relaxed min-h-[76px]">
            {currentDeck.text}
          </p>

          {currentDeck.answer && showAnswer && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Jawab: {currentDeck.answer}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {currentDeck.answer && !showAnswer && (
              <button
                type="button"
                onClick={() => setShowAnswer(true)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
              >
                Jawab Dekho
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDeckIdx((i) => (i + 1) % DECK_ITEMS.length);
                setShowAnswer(false);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Agla
            </button>
            <button
              type="button"
              onClick={() => onSpeak(currentDeck.text)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-medium"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Sunao
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(currentDeck.text);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                } catch {
                  // ignore
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-zinc-700 dark:text-zinc-300 text-xs"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        {/* Mini Trivia Quiz */}
        <div className="rounded-2xl border border-zinc-200 dark:border-sky-500/20 bg-white dark:bg-[#09101B] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-400" />
              <h3 className="font-display font-semibold text-sm text-zinc-900 dark:text-sky-100">
                Quick Quiz
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-300 font-semibold">
              <Trophy className="w-3.5 h-3.5" />
              Score: {quizScore}
            </span>
          </div>
          <p className="text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {currentQuiz.q}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {currentQuiz.options.map((opt, i) => {
              let cls = 'border-zinc-200 dark:border-sky-500/20 bg-zinc-50 dark:bg-[#060B14] text-zinc-800 dark:text-zinc-200';
              if (picked !== null) {
                if (i === currentQuiz.correct) cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200';
                else if (i === picked) cls = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-200';
              }
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={picked !== null}
                  onClick={() => {
                    setPicked(i);
                    if (i === currentQuiz.correct) setQuizScore((s) => s + 1);
                  }}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors ${cls}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <div className="space-y-2">
              <p className="text-[11px] text-zinc-600 dark:text-zinc-300">{currentQuiz.explain}</p>
              <button
                type="button"
                onClick={() => {
                  setQuizIdx((i) => (i + 1) % QUIZ_ITEMS.length);
                  setPicked(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-medium"
              >
                Next Question
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
