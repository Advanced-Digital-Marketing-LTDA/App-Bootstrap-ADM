/** The commit this build came from: a full GitHub SHA, or local when the build says so. */
export function sourceCommit(value: string | undefined): string {
  if (value === undefined || (value !== 'local' && !/^[a-f0-9]{40}$/i.test(value))) {
    throw new Error('SOURCE_COMMIT must be a full GitHub commit SHA or local');
  }
  return value;
}
