export default function Loading() {
  return (
    <div data-map-screen className="relative h-full md:flex">
      <div className="bg-page absolute inset-x-0 bottom-0 z-10 h-1/2 space-y-4 rounded-t-2xl p-6 md:static md:h-full md:w-[340px] lg:w-[420px]">
        <p role="status" className="font-semibold">
          Finding the road…
        </p>
        <div className="bg-panel h-8 rounded-md" />
        <div className="bg-panel h-20 rounded-md" />
        <div className="bg-panel h-20 rounded-md" />
      </div>
      <div className="bg-panel h-full md:flex-1" />
    </div>
  );
}
