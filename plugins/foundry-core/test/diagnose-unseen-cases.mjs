/**
 * 52 credential cases written after the redactor was finished and never used to tune it. Seven still
 * print with `--excerpts` or `slice`; that is the rate SKILL.md and the CLI reference publish. Do not
 * fix the redactor for one of these: write a new set and measure again. Made-up values, assembled at
 * run time.
 */
const j = (...p) => p.join('');
const A = j('Badger7', 'Clover3', 'Tundra');
const W = j('simple', 'wordy', 'phrase');
const pw = j('pass', 'word');
const PW = pw.toUpperCase();
export const UNSEEN_CASES = {
  'k8s secret stringData': [`stringData:\n  ${pw}: >-\n    ${A}\n    more`, A],
  'k8s env entry': [`- name: DB_${PW}\n  value: ${A}`, A],
  'docker inspect env list': [`"Env": ["PATH=/bin", "PG${PW}=${A}"]`, A],
  'gh secret set': [`gh secret set DEPLOY_TOKEN --body ${A}`, A],
  'vault kv': [`vault kv put secret/app ${pw}=${W}`, W],
  'aws ssm': [`aws ssm put-parameter --name /app/db_${pw} --value ${A}`, A],
  'aws ssm json': [`{"Parameter":{"Name":"/app/db_${pw}","Type":"SecureString","Value":"${A}"}}`, A],
  'npmrc': [`//registry.example.test/:_authToken=${A}`, A],
  'pip index': [`--index-url https://__token__:${A}@pypi.example.test/simple`, A],
  'netrc one line': [`machine h.test login bob ${pw} ${W}`, W],
  'netrc lines': [`machine h.test\n  login bob\n  ${pw} ${W}`, W],
  'pgpass': [`db.test:5432:app:bob:${A}`, A],
  'htpasswd cmd': [`htpasswd -b file bob ${A}`, A],
  'openssl pass': [`openssl enc -aes-256-cbc -pass pass:${A}`, A],
  'keytool': [`keytool -storepass ${A} -list`, A],
  'spring properties': [`spring.datasource.${pw}=${W}`, W],
  'django settings': [`SECRET_KEY = 'django-insecure-${A}'`, A],
  'laravel env': [`APP_KEY=base64:${A}==`, A],
  'jdbc query': [`jdbc:postgresql://h.test/app?user=bob&${pw}=${A}`, A],
  'odbc': [`Driver={x};Server=h;Uid=bob;Pwd=${A};`, A],
  'query string': [`GET /cb?access_token=${A}&state=1`, A],
  'set-cookie': [`Set-Cookie: session=${A}; HttpOnly`, A],
  'x-api-key header': [`-H 'X-Api-Key: ${A}'`, A],
  'x-auth header upper': [`X-AUTH-TOKEN: ${W}`, W],
  'graphql variables': [`{"variables":{"input":{"new${pw[0].toUpperCase()}${pw.slice(1)}":"${W}"}}}`, W],
  'python kwargs': [`psycopg2.connect(host="h", ${pw}='${W}')`, W],
  'python getenv default': [`os.getenv("DB_${PW}", "${W}")`, W],
  'python f triple': [`TOKEN = """\n${A}\n"""`, A],
  'ts non-null': [`const token = cfg.token ?? "${A}";`, A],
  'ts type assertion': [`const apiKey = <string>"${A}";`, A],
  'rust const': [`const API_TOKEN: &str = "${A}";`, A],
  'kotlin val': [`val clientSecret: String = "${A}"`, A],
  'java setter': [`ds.setPassword("${W}");`, W],
  'java builder': [`.${pw}("${W}")`, W],
  'php define': [`define('DB_${PW}', '${W}');`, W],
  'powershell': [`$env:API_TOKEN = "${A}"`, A],
  'powershell securestring': [`ConvertTo-SecureString "${A}" -AsPlainText -Force`, A],
  'bash read here string': [`kubectl login --token-stdin <<< "${A}"`, A],
  'fish set': [`set -gx API_TOKEN ${A}`, A],
  'log kv json escaped twice': [JSON.stringify(JSON.stringify({ msg: { [pw]: W } })), W],
  'log quoted value with comma': [`level=info ${pw}="${W}, extra ${A}"`, A],
  'diff removed': [`-  ${pw}: ${W}\n+  ${pw}: x`, W],
  'markdown table': [`| ${pw} | ${A} |`, A],
  'markdown code': [`The token: \`${A}\``, A],
  'sentence with colon': [`Your temporary ${pw} is: ${W}`, W],
  'sentence italian': [`La ${pw} è ${A}`, A],
  'french name': [`mot de passe : ${A}`, A],
  'pin': [`PIN=${A}`, A],
  'webhook url path': [`https://hooks.example.test/services/T000/B000/${A}`, A],
  'multi line aws cred file': [`aws_access_key_id = X\naws_secret_access_key = ${A}`, A],
  'tfvars map': [`credentials = {\n  user = "bob"\n  pass = "${A}"\n}`, A],
  'helm set': [`helm upgrade app . --set auth.root${pw[0].toUpperCase()}${pw.slice(1)}=${W}`, W],
};
