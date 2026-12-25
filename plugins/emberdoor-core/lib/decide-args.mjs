/**
 * The arguments of `emberdoor decide <id> --choose <answer> ...`, read by the command (lib/decisions-cli.mjs) and by
 * the hook that shows a person what the command would record (lib/decide-call.mjs): one reading, so that the two
 * cannot differ. Each option is given once and there is one id; anything else is refused, never chosen between.
 */

const OPTION = /^--(choose|by|reason|expires)$/;

/** @returns {{ id: string|undefined, answer: Record<string, string>, problem: 'twice'|'usage'|null }} */
export function decideArgs(args) {
  const answer = {};
  let [id, problem] = [undefined, null];
  for (let i = 0; i < args.length; i += 1) {
    const key = OPTION.exec(args[i])?.[1];
    if (key && args[i + 1] !== undefined) {
      if (Object.hasOwn(answer, key)) problem = 'twice';
      i += 1;
      answer[key] = args[i];
    } else if (!args[i].startsWith('--') && id === undefined) id = args[i];
    else problem = problem ?? 'usage';
  }
  return { id, answer, problem: problem ?? (id ? null : 'usage') };
}
