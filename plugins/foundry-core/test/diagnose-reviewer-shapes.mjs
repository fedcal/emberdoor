/**
 * 24 credential shapes chosen by an independent reviewer who had not read this repository's own
 * cases. They lean towards values with no name beside them. Not used to tune the redactor: how many
 * still print with `--excerpts` is a published rate. `value` is 32 letters and digits, assembled at
 * run time; a shape that needs hex takes `hex`.
 */
const j = (...p) => p.join('');
const pw = j('pass', 'word');
export const value = j('Kq7Wz3Rb9T', 'x5Nd2Vh8Lm', '4Pc6Jf1Gs0', 'Yt');
export const hex = j('9f3a7c1e5b', '8d2064af', '71c93e5d0b', '46').repeat(3).slice(0, 64);

const SHAPES = {
  dockerAuth: (v) => `{"auths":{"registry.example":{"auth":"${v}"}}}`, npmrcLegacy: (v) => `//registry.example/:_${pw}=${v}`, k8sSecret: (v) => `kind: Secret\ndata:\n  db: ${v}`,
  azureConn: (v) => `DefaultEndpointsProtocol=https;AccountName=x;${j('Account', 'Key')}=${v};EndpointSuffix=core.windows.net`, sas: (v) => `https://x.blob.core.windows.net/c?sv=2024&sig=${v}`,
  slackHook: (v) => `https://${j('hooks.sl', 'ack.com')}/services/T0AAAAAAA/B0AAAAAAA/${v}`, telegram: (v) => `https://api.telegram.org/bot123456789:${v}/getMe`, curlU: (v) => `curl -u admin:${v} https://x.example`,
  mysqlP: (v) => `mysql -uroot -p${v} app`, sshpass: (v) => `sshpass -p ${v} ssh h`, htpasswd: (v) => `htpasswd -b f joe ${v}`, digest: (v) => `X-Amz-Signature=${v}`, vault: (v) => `hvs.${v}`,
  tableRow: (v) => `| DB_${pw.toUpperCase()} | ${v} |`, columnar: (v) => `NAME          VALUE\nDB_${pw.toUpperCase()}   ${v}`, prose: (v) => `use ${v} as the ${pw}`, otp: (v) => `recovery codes: ${v}`,
  ageKey: (v) => `${j('AGE-SECRET', '-KEY-1')}${v.toUpperCase()}`, sendgrid: (v) => `${j('S', 'G.')}${v.slice(0, 22)}.${v}`, digitalocean: (v) => `${j('dop', '_v1_')}${v}`,
  jdbc: (v) => `jdbc:oracle:thin:scott/${v}@//db:1521/x`, xml: (v) => `<add key="${pw}" value="${v}"/>`, dsn: (v) => `Server=db;User Id=sa;Pwd=${v};`, italian: (v) => `parola d'ordine: ${v}`,
};
const HEX = ['digest', 'digitalocean'];

/** name -> [text, value]. */
export const REVIEWER_SHAPES = Object.fromEntries(Object.entries(SHAPES).map(([k, f]) => { const v = HEX.includes(k) ? hex : value; return [k, [f(v), v]]; }));

/** The reviewer's measure of a leak: 8 or more characters of the value in a row, in any case. */
export function leaks(output, v) {
  const [low, w] = [output.toLowerCase(), v.toLowerCase()];
  for (let i = 0; i + 8 <= w.length; i += 1) if (low.includes(w.slice(i, i + 8))) return true;
  return false;
}
