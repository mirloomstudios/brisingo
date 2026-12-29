// Ends a command with one clear line, for things the user can put right. Real bugs still throw, with their stack.
export function stop(message) {
  console.error(message);
  process.exit(1);
}
