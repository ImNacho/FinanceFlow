export default function Loading() {
  return (
    <main
      id="main-content"
      className="min-h-screen max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-28 space-y-6 animate-apple-view"
      aria-busy="true"
      aria-label="Cargando FinanceFlow"
    >
      {/* Header flotante en esqueleto */}
      <div className="flex items-center justify-between gap-4 bg-rose-card border border-rose-subtle rounded-2xl px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-zinc-900/10 dark:bg-white/10 animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-28 rounded-md bg-zinc-900/10 dark:bg-white/10 animate-pulse" />
            <div className="h-2.5 w-20 rounded-md bg-zinc-900/5 dark:bg-white/5 animate-pulse" />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-8 w-28 rounded-xl bg-zinc-900/10 dark:bg-white/10 animate-pulse hidden sm:block" />
          <div className="w-9 h-9 rounded-full bg-zinc-900/10 dark:bg-white/10 animate-pulse" />
        </div>
      </div>

      {/* Hero Aurora Prism en esqueleto */}
      <div className="ff-hero-prism rounded-3xl p-6 sm:p-8 min-h-[190px] flex flex-col justify-between gap-6">
        <div className="space-y-2.5">
          <div className="h-3 w-36 rounded-full bg-white/25 animate-pulse" />
          <div className="h-10 w-64 max-w-full rounded-xl bg-white/30 animate-pulse" />
        </div>
        <div className="flex flex-wrap gap-2.5">
          <div className="h-9 w-32 rounded-xl bg-white/20 animate-pulse" />
          <div className="h-9 w-36 rounded-xl bg-white/15 animate-pulse" />
          <div className="h-9 w-28 rounded-xl bg-white/15 animate-pulse" />
        </div>
      </div>

      {/* 4 tarjetas KPI cromáticas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {['ff-tile-emerald', 'ff-tile-coral', 'ff-tile-violet', 'ff-tile-amber'].map((tile) => (
          <div key={tile} className={`${tile} rounded-2xl p-4 sm:p-5 space-y-3`}>
            <div className="h-3 w-20 rounded-md bg-zinc-900/10 dark:bg-white/15 animate-pulse" />
            <div className="h-7 w-28 rounded-lg bg-zinc-900/15 dark:bg-white/20 animate-pulse" />
            <div className="h-2.5 w-24 rounded-md bg-zinc-900/10 dark:bg-white/10 animate-pulse" />
          </div>
        ))}
      </div>

      {/* Paneles Bento secundarios */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-rose-card border border-rose-subtle rounded-3xl p-6 space-y-4">
          <div className="h-4 w-40 rounded-md bg-zinc-900/10 dark:bg-white/10 animate-pulse" />
          <div className="space-y-3">
            <div className="h-12 w-full rounded-2xl bg-zinc-900/5 dark:bg-white/5 animate-pulse" />
            <div className="h-12 w-full rounded-2xl bg-zinc-900/5 dark:bg-white/5 animate-pulse" />
            <div className="h-12 w-full rounded-2xl bg-zinc-900/5 dark:bg-white/5 animate-pulse" />
          </div>
        </div>
        <div className="bg-rose-card border border-rose-subtle rounded-3xl p-6 space-y-4">
          <div className="h-4 w-44 rounded-md bg-zinc-900/10 dark:bg-white/10 animate-pulse" />
          <div className="h-40 w-full rounded-2xl bg-zinc-900/5 dark:bg-white/5 animate-pulse" />
        </div>
      </div>
    </main>
  );
}
