"use client";

import { createContext, use, type ReactNode } from "react";
import { type Language } from "./config";
import { translator, type Message } from "./translate";

const LanguageContext = createContext<Language>("de");

export const LanguageProvider = ({ language, children }: { language: Language; children: ReactNode }) => (
  <LanguageContext value={language}>{children}</LanguageContext>
);

export const useT = () => translator(use(LanguageContext));

/** A plain text for components that are used on the server and in the browser. */
export const Text = ({ of }: { of: Message }) => useT().known(of);
