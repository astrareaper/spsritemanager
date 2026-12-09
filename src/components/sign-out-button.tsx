export function SignOutButton({ className = "" }: { className?: string }) {
  return (
    <form action="/auth/signout" method="post">
      <button
        type="submit"
        className={`rounded-lg px-3 py-1.5 text-sm text-slate-300 hover:bg-white/10 hover:text-white ${className}`}
      >
        Sign out
      </button>
    </form>
  );
}
