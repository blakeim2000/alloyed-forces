/** Visible marker for unbuilt features. Grep for <Todo to find open work. */
export function Todo({ children }: { children: React.ReactNode }) {
  return <div className="todo">TODO · {children}</div>;
}
