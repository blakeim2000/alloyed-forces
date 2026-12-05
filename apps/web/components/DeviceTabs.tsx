import Link from "next/link";

export function DeviceTabs({ id }: { id: string }) {
  return (
    <div className="tabs">
      <Link href={`/devices/${id}`}>Twin & sync</Link>
      <Link href={`/devices/${id}/failure-map`}>Failure map</Link>
      <Link href={`/devices/${id}/debug`}>I have a problem</Link>
    </div>
  );
}
