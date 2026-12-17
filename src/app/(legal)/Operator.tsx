import { contactEmail, legalValue } from "@/lib/legal-config.mjs";

const name = legalValue(process.env.LEGAL_NAME);
const street = legalValue(process.env.LEGAL_STREET);
const city = legalValue(process.env.LEGAL_CITY);
const country = legalValue(process.env.LEGAL_COUNTRY);
const email = contactEmail(process.env);
const extra = legalValue(process.env.LEGAL_CONTACT_EXTRA);

export const complete = Boolean(name && street && city && country && email);

export function Operator() {
  if (!complete) return <aside>Entwurf – die Angaben zum Anbieter sind noch unvollständig.</aside>;
  return <address>
    <strong>{name}</strong><br/>{street}<br/>{city}<br/>{country}<br/>
    <a href={"mailto:" + email}>{email}</a>
    {extra && <><br/>{extra}</>}
  </address>;
}
