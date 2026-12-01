import { useId } from "react";
import { artistTypeDetails, artistTypes, type ArtistType } from "../../types/domain";
import { RadioCard } from "../RadioCard/RadioCard";
import "../Molecules.css";

export function ArtistTypeSelector({ value, onChange, disabled = false }: {
  value: ArtistType; onChange: (value: ArtistType) => void; disabled?: boolean;
}) {
  const name = useId();
  return <fieldset className="artist-type-selector" disabled={disabled}>
    <legend>Artist type</legend>
    <div className="artist-type-selector__choices">
      {artistTypes.map((type) => <RadioCard key={type} name={name} value={type}
        label={artistTypeDetails[type].label} description={artistTypeDetails[type].description}
        actionDomain={artistTypeDetails[type].mediaKind} checked={value === type}
        onChange={() => onChange(type)} />)}
    </div>
  </fieldset>;
}
