const name = process.env.LEGAL_NAME?.trim();
const street = process.env.LEGAL_STREET?.trim();
const city = process.env.LEGAL_CITY?.trim();
const country = process.env.LEGAL_COUNTRY?.trim();
const email = process.env.NEXT_PUBLIC_CONTACT?.trim();
const extra = process.env.LEGAL_CONTACT_EXTRA?.trim();

export const complete = Boolean(name && street && city && country && email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));

export function Operator() {
  if (!complete) return <aside>Entwurf – die Angaben zum Anbieter sind noch unvollständig.</aside>;
  return <address>
    <strong>{name}</strong><br/>{street}<br/>{city}<br/>{country}<br/>
    <a href={"mailto:" + email}>{email}</a>
    {extra && <><br/>{extra}</>}
  </address>;
}
