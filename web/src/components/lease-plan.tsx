// A schematic illustration, not a floor plan of the demo property.
export function LeasePlan({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 560 450" fill="none" aria-hidden="true" focusable="false">
      <g stroke="currentColor" strokeWidth="1.25">
        <path d="M71 63h371v308H71V63Zm19 20h332v268H90V83Z" />
        <path d="M220 83v93m0 42v55m0 42v36m0-213h202m-202 88h202m-332 33h130m114-121v88" />
        <path d="M220 176h42a42 42 0 0 1-42 42m0 55h-42a42 42 0 0 0 42 42M334 180h42a42 42 0 0 1-42 42" />
        <path d="M104 98h74v52h-74zM104 111h74m-62-13v13m50-13v13m-62 164h45v60h-45zm11 0v60m141-97h151v28H256zm96-82h53v54h-53zm12 0v54" />
        <path d="M71 43h371M71 49V37m371 12V37M49 63v308m6-308H43m12 308H43m27 22h371m-371 7v-14m371 14v-14" />
        <path d="M457 83h18m-9-9v18M486 351h28m-14-14v28M96 404h20m-10-10v20" />
      </g>
    </svg>
  );
}
