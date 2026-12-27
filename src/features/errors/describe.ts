export type ErrorReport = { name: string; place: string; frames: string[] };

/** The address without anything that points to a person or a purchase. */
export const placeOf = (pathname: string) =>
  pathname
    .split(/[?#]/)[0]!
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[id]")
    .replace(/[^A-Za-z0-9_./()[\]-]/g, "")
    .slice(0, 160) || "/";

/**
 * What a developer needs to find a mistake, and nothing else. The message is left out on purpose:
 * it can contain what someone typed. Only positions inside our own scripts and libraries are kept.
 */
export function describeError(error: unknown, pathname: string): ErrorReport {
  const known = error instanceof Error ? error : null;
  const name = known && /^[A-Za-z]{1,60}$/.test(known.name) ? known.name : "Error";
  const stack = known?.stack ?? "";
  // Chrome and Node repeat the message at the top of the stack.
  const message = known?.message ?? "";
  const at = message ? stack.indexOf(message) : -1;
  const frames = stack
    .slice(at < 0 ? 0 : at + message.length)
    .split("\n")
    .flatMap((line) => {
      const position = /((?:\/_next\/|\.next\/|node_modules\/|\/src\/)[^\s?#]*?)(?:\?[^\s:]*)?:(\d+):(\d+)\)?$/.exec(
        line.trim(),
      );
      return position ? [`${position[1]!.replace(/^\/_next\//, "_next/")}:${position[2]}:${position[3]}`] : [];
    })
    .slice(0, 8);
  return { name, place: placeOf(pathname), frames };
}
