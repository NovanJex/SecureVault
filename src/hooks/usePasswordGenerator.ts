// usePasswordGenerator — 密码学安全密码/助记词生成器 Hook（BIP39）

import React, { useState, useCallback, useEffect } from "react";
import { secureRandomIndex } from "../utils/vaultStorage";
import { BIP39_WORD_LIST } from "../utils/wordlist";
import type { PasswordConfig } from "../types";

export interface UsePasswordGeneratorReturn {
  genType: "random" | "passphrase";
  setGenType: React.Dispatch<React.SetStateAction<"random" | "passphrase">>;
  genConfig: PasswordConfig;
  setGenConfig: React.Dispatch<React.SetStateAction<PasswordConfig>>;
  passphraseWords: number;
  setPassphraseWords: React.Dispatch<React.SetStateAction<number>>;
  passphraseSeparator: string;
  setPassphraseSeparator: React.Dispatch<React.SetStateAction<string>>;
  passphraseCapitalize: boolean;
  setPassphraseCapitalize: React.Dispatch<React.SetStateAction<boolean>>;
  passphraseAddNumber: boolean;
  setPassphraseAddNumber: React.Dispatch<React.SetStateAction<boolean>>;
  generatedPass: string;
  generatorHistory: string[];
  generatePassword: () => void;
  saveGeneratedToHistory: () => void;
  clearGeneratorHistory: (allModes?: boolean) => void;
  calculateEntropy: (length: number, config: PasswordConfig) => number;
  calculatePassphraseEntropy: (wordsCount: number) => number;
}

const DEFAULT_CONFIG: PasswordConfig = {
  length: 16,
  useUppercase: true,
  useLowercase: true,
  useNumbers: true,
  useSymbols: true,
  excludeConfuse: true,
};

export function usePasswordGenerator(): UsePasswordGeneratorReturn {
  const [genType, setGenType] = useState<"random" | "passphrase">("random");
  const [genConfig, setGenConfig] = useState<PasswordConfig>(DEFAULT_CONFIG);
  const [passphraseWords, setPassphraseWords] = useState(4);
  const [passphraseSeparator, setPassphraseSeparator] = useState("-");
  const [passphraseCapitalize, setPassphraseCapitalize] = useState(true);
  const [passphraseAddNumber, setPassphraseAddNumber] = useState(true);
  const [generatedPass, setGeneratedPass] = useState("");
  // 按模式隔离的生成历史：随机密码 / 助记词短语互不影响
  const [histories, setHistories] = useState<Record<"random" | "passphrase", string[]>>({
    random: [],
    passphrase: [],
  });
  const generatorHistory = histories[genType];

  const buildCharPools = useCallback((config: PasswordConfig): string[] => {
    const rawPools: string[] = [];
    if (config.useLowercase) rawPools.push("abcdefghijklmnopqrstuvwxyz");
    if (config.useUppercase) rawPools.push("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    if (config.useNumbers) rawPools.push("0123456789");
    if (config.useSymbols) rawPools.push("!@#$%^&*()_+-=[]{}|;:,.<>?");
    return rawPools
      .map((p) => (config.excludeConfuse ? p.replace(/[il1o0OI|]/g, "") : p))
      .filter((p) => p.length > 0);
  }, []);

  /** 熵值计算：随机密码模式（按实际可用字符池精确计算） */
  const calculateEntropy = useCallback((length: number, config: PasswordConfig) => {
    const pool = buildCharPools(config).reduce((sum, s) => sum + s.length, 0);
    if (pool === 0) return 0;
    return Math.round(length * Math.log2(pool));
  }, [buildCharPools]);

  /** 熵值计算：助记词短语模式（BIP39: log2(2048) = 11 bits/word + 可选两位数 log2(90)） */
  const calculatePassphraseEntropy = useCallback((wordsCount: number) => {
    const extra = passphraseAddNumber ? Math.log2(90) : 0;
    return Math.round(wordsCount * 11 + extra);
  }, [passphraseAddNumber]);

  /** 生成密码 — 使用 crypto.getRandomValues()，保证每种已选字符集至少出现 1 位 */
  const generatePassword = useCallback(() => {
    if (genType === "passphrase") {
      const words: string[] = [];
      for (let i = 0; i < passphraseWords; i++) {
        let word = BIP39_WORD_LIST[secureRandomIndex(BIP39_WORD_LIST.length)];
        if (passphraseCapitalize) {
          word = word.charAt(0).toUpperCase() + word.slice(1);
        }
        words.push(word);
      }
      let passphrase = words.join(passphraseSeparator);
      if (passphraseAddNumber) {
        passphrase += passphraseSeparator + (secureRandomIndex(90) + 10);
      }
      setGeneratedPass(passphrase);
      return;
    }

    const pools = buildCharPools(genConfig);
    const allChars = pools.join("");
    if (!allChars) { setGeneratedPass(""); return; }

    const result: string[] = [];
    // 先从每个启用的字符集各取 1 位（长度允许时）
    for (const pool of pools) {
      if (result.length < genConfig.length) {
        result.push(pool[secureRandomIndex(pool.length)]);
      }
    }
    while (result.length < genConfig.length) {
      result.push(allChars[secureRandomIndex(allChars.length)]);
    }
    // Fisher-Yates 洗牌消除固定位置偏差
    for (let i = result.length - 1; i > 0; i--) {
      const j = secureRandomIndex(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    setGeneratedPass(result.join(""));
  }, [genType, genConfig, buildCharPools, passphraseWords, passphraseSeparator, passphraseCapitalize, passphraseAddNumber]);

  /** 保存当前生成的密码到「当前模式」的历史缓存（上限 20 条，重复不追加） */
  const saveGeneratedToHistory = useCallback(() => {
    if (!generatedPass) return;
    setHistories(prev => {
      const list = prev[genType];
      if (list.includes(generatedPass)) return prev;
      return { ...prev, [genType]: [generatedPass, ...list.slice(0, 19)] };
    });
  }, [generatedPass, genType]);

  /** 清空生成历史；传 true 时同时清空所有模式（用于锁定保险箱） */
  const clearGeneratorHistory = useCallback((allModes = false) => {
    if (allModes) {
      setHistories({ random: [], passphrase: [] });
      setGeneratedPass("");
      return;
    }
    setHistories(prev => ({ ...prev, [genType]: [] }));
  }, [genType]);

  // 参数变更时自动重新生成
  useEffect(() => {
    generatePassword();
  }, [generatePassword]);

  return {
    genType, setGenType,
    genConfig, setGenConfig,
    passphraseWords, setPassphraseWords,
    passphraseSeparator, setPassphraseSeparator,
    passphraseCapitalize, setPassphraseCapitalize,
    passphraseAddNumber, setPassphraseAddNumber,
    generatedPass, generatorHistory,
    generatePassword, saveGeneratedToHistory, clearGeneratorHistory,
    calculateEntropy, calculatePassphraseEntropy,
  };
}
