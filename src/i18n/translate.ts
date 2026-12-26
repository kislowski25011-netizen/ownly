import { Fragment, createElement, type ReactNode } from "react";
import { type Language } from "./config";
import { de } from "./de";

/**
 * The English text is the key, so the code stays readable and English needs no second file.
 * `de` has to cover every key: a missing German text is a type error, not a surprise on the page.
 * Two meanings of one word are told apart with a note after "||", which is never shown.
 */
export type Message = keyof typeof de;

type Names<Text extends string> = Text extends `${string}{${infer Name}}${infer Rest}` ? Name | Names<Rest> : never;
type Values<Text extends string, Value> = [Names<Text>] extends [never] ? [] : [values: Record<Names<Text>, Value>];
type PluralValues<Text extends string> = [Exclude<Names<Text>, "n">] extends [never]
  ? []
  : [values: Record<Exclude<Names<Text>, "n">, string | number>];

/** Messages without a gap to fill, for labels that are kept in lists. */
export type PlainMessage = { [Key in Message]: [Names<Key>] extends [never] ? Key : never }[Message];

export type Translate = {
  <Key extends Message>(key: Key, ...values: Values<Key, string | number>): string;
  /** Picks the text for one or several. The number is available as {n}. */
  count: <One extends Message, Many extends Message>(
    n: number,
    one: One,
    many: Many,
    ...values: PluralValues<One | Many>
  ) => string;
  /** Like t, but the values may be elements such as links. */
  rich: <Key extends Message>(key: Key, ...values: Values<Key, ReactNode>) => ReactNode;
  /** For text that is only known while running: names from the database, errors from the server. */
  known: (text: string, values?: Record<string, string | number>) => string;
  language: Language;
};

const withoutNote = (key: string) => key.split("||")[0] ?? key;
const fill = (text: string, values: Record<string, string | number> = {}) =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));

function create(language: Language): Translate {
  const lookup = (key: string) => (language === "de" && Object.hasOwn(de, key) ? de[key as Message] : withoutNote(key));
  const t = (key: string, values?: Record<string, string | number>) => fill(lookup(key), values);
  return Object.assign(t, {
    count: (n: number, one: string, many: string, values?: Record<string, string | number>) =>
      fill(lookup(n === 1 ? one : many), { ...values, n }),
    rich: (key: string, values: Record<string, ReactNode> = {}) =>
      lookup(key)
        .split(/(\{\w+\})/)
        .map((part, index) =>
          createElement(Fragment, { key: index }, /^\{\w+\}$/.test(part) ? values[part.slice(1, -1)] : part),
        ),
    known: (text: string, values?: Record<string, string | number>) => fill(lookup(text), values),
    language,
  }) as Translate;
}

const translators = { de: create("de"), en: create("en") };
export const translator = (language: Language) => translators[language];

export const isMessage = (text: string): text is Message => Object.hasOwn(de, text);

/** Marks a text for translation where it is only shown later, such as in a validation rule. */
export const message = <Key extends PlainMessage>(key: Key) => key;
