import React, {createContext, useContext, useMemo} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import type {WordStamp} from '../scene-graph/types';

export type Phrase = {words: WordStamp[]; start: number; end: number; text: string};

/** Pure helpers, exported so tests and the scene-graph builder share them. */
export const activeWordAt = (words: WordStamp[], t: number): number => {
  let lo = 0, hi = words.length - 1, hit = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid].start <= t) { hit = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return hit >= 0 && t < words[hit].end + 0.12 ? hit : -1;
};

export const groupPhrases = (words: WordStamp[], maxWords = 3, maxGap = 0.35): Phrase[] => {
  const out: Phrase[] = [];
  let cur: WordStamp[] = [];
  const flush = () => {
    if (!cur.length) return;
    out.push({words: cur, start: cur[0].start, end: cur[cur.length - 1].end,
      text: cur.map((w) => w.word).join(' ')});
    cur = [];
  };
  for (const w of words) {
    const prev = cur[cur.length - 1];
    if (prev && (w.start - prev.end > maxGap || cur.length >= maxWords)) flush();
    cur.push(w);
    if (/[.!?,;:]$/.test(w.word)) flush();
  }
  flush();
  return out;
};

type Ctx = {words: WordStamp[]; time: number; activeIndex: number; activeWord: WordStamp | null};
const WordCtx = createContext<Ctx>({words: [], time: 0, activeIndex: -1, activeWord: null});

/** Provides activeWord(frame) to every caption/text primitive below it. */
export const WordTimeline: React.FC<{words: WordStamp[]; children: React.ReactNode}> = ({words, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const time = frame / fps;
  const value = useMemo(() => {
    const activeIndex = activeWordAt(words, time);
    return {words, time, activeIndex, activeWord: activeIndex >= 0 ? words[activeIndex] : null};
  }, [words, time]);
  return <WordCtx.Provider value={value}>{children}</WordCtx.Provider>;
};

export const useWordTimeline = () => useContext(WordCtx);
