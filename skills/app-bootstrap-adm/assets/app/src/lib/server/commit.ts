/** The commit this build came from: a full GitHub SHA, or local when none was given. */
export function sourceCommit(value: string | undefined): string {
  const commit = value || 'local';
  if (commit !== 'local' && !/^[a-f0-9]{40}$/i.test(commit)) {
    throw new Error('SOURCE_COMMIT must be a full GitHub commit SHA or local');
  }
  return commit;
}
