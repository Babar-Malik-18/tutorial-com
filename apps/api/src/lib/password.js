/** Same rules as the web form (SRS M1-FE-1): at least 8 characters, a letter and a number. */
export function passwordIssues(password) {
  const issues = [];
  if (password.length < 8) issues.push("at least 8 characters");
  if (!/[A-Za-z]/.test(password)) issues.push("a letter");
  if (!/\d/.test(password)) issues.push("a number");
  return issues;
}
