/**
 * Operator name and e-mail address for the legal pages.
 *
 * Both are stored as character codes and assembled at render time, so neither
 * appears as plain text in the JavaScript bundle where harvesting bots scan for
 * names and addresses.
 */
const NAME = [76, 117, 107, 97, 115, 32, 68, 111, 110, 121];
const MAIL = [
  65, 116, 104, 101, 110, 97, 65, 115, 117, 108, 107, 64, 103, 109, 97, 105, 108, 46, 99, 111, 109,
];

const decode = (codes: readonly number[]) => String.fromCharCode(...codes);

/** URL of the central privacy policy covering all of the operator's Pages sites. */
export const CENTRAL_PRIVACY_URL = 'https://yoyold.github.io/yoyoldhp/datenschutz.html';

export function OperatorContact() {
  const mail = decode(MAIL);
  return (
    <p>
      <strong className="text-fg">{decode(NAME)}</strong>
      <br />
      E-Mail:{' '}
      <a href={`mailto:${mail}`} rel="nofollow" className="underline hover:text-fg">
        {mail}
      </a>
    </p>
  );
}
