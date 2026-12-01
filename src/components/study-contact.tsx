import { contactEmail, copy } from "@/lib/copy";
import type { Locale } from "@/lib/types";

// The same contact sentence on the introduction and thank-you pages.
export const StudyContact = ({ locale }: { locale: Locale }) => {
  const [before, after] = copy[locale].contact;
  return (
    <small className="study-contact">
      {before}
      <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
      {after}
    </small>
  );
};
