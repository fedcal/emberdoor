// The Workflow tool reads `export const meta` and runs the rest of the file as the body of an async
// function, so a top-level `return` and `await` are legal there and `node --check` (which reads the
// file as a module) reports a false "Illegal return statement". This compiles the source the way it
// runs. It is an approximation of the runtime, not the runtime: only syntax is judged.

const AsyncFunction = (async () => {}).constructor;

/** The syntax error message of a workflow source, or null. The source is compiled, never run. */
export function workflowSyntaxError(source) {
  try {
    new AsyncFunction(source.replace(/^export const meta\b/m, 'const meta'));
    return null;
  } catch (e) {
    if (e instanceof SyntaxError) return e.message;
    throw e;
  }
}
