import { type SourceId, SOURCES, sourceNumber } from "@/content/sources";

/** Numbered reference marks linking to the source list at the foot of the page. */
export function Refs({ ids }: { ids: readonly SourceId[] }) {
  return (
    <span className="refs">
      {ids.map((id, i) => {
        const number = sourceNumber(id);
        return (
          <span key={id}>
            {i > 0 && ","}
            <a href={`#source-${id}`} aria-label={`Source ${number}: ${SOURCES[number - 1].short}`}>
              {number}
            </a>
          </span>
        );
      })}
    </span>
  );
}
