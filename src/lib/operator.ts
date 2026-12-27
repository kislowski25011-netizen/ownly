import "server-only";
import { z } from "zod";

/**
 * Who runs this site. Read from the environment, never made up. Section 5 DDG asks at least for a name, an address and
 * an email address. Whether more is needed depends on the operator and is a question for a lawyer.
 */
const REQUIRED = { name: "OPERATOR_NAME", address: "OPERATOR_ADDRESS", email: "OPERATOR_EMAIL" } as const;
export type OperatorField = keyof typeof REQUIRED;
export type Operator = {
  name: string | null;
  /** One line per entry. In the variable they are separated by a semicolon. */
  address: string[];
  email: string | null;
  phone: string | null;
  representative: string | null;
  register: string | null;
  vatId: string | null;
  missing: OperatorField[];
};

/** Text from .env.example that nobody replaced is as good as nothing. */
const read = (value: string | undefined) => {
  const text = value?.trim();
  return text && !/\bexample\b|beispiel|muster(mann|frau|firma|stra|stadt|weg)|todo|xxx/i.test(text) ? text : null;
};

export function getOperator(source: Record<string, string | undefined> = process.env): Operator {
  const email = read(source.OPERATOR_EMAIL);
  const lines = (read(source.OPERATOR_ADDRESS) ?? "")
    .split(";")
    .map((line) => line.trim())
    .filter(Boolean);
  const known = {
    name: read(source.OPERATOR_NAME),
    // One line cannot hold a street and a town.
    address: lines.length > 1 ? lines : [],
    email: z.email().safeParse(email).success ? email : null,
  };
  return {
    ...known,
    phone: read(source.OPERATOR_PHONE),
    representative: read(source.OPERATOR_REPRESENTATIVE),
    register: read(source.OPERATOR_REGISTER),
    vatId: read(source.OPERATOR_VAT_ID),
    missing: (Object.keys(REQUIRED) as OperatorField[]).filter((field) => !known[field]?.length),
  };
}

/** The names of the variables that still have to be set before the site may be shown to the public. */
export const missingOperatorVariables = (source?: Record<string, string | undefined>) =>
  getOperator(source).missing.map((field) => REQUIRED[field]);
