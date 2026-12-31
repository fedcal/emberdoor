/**
 * What can be seen in robot source without running it (REQ-CONS-IND-044). Node standard library only. Every line is a place to look at: a
 * limit may sit in another file, and the reviewer decides.
 */
import { lineOf, own, read, under, withoutComments } from './common.mjs';

const SOURCE = ['**/*.{py,cpp,cc,cxx,hpp,h,c}'];
const COMMAND_TOPIC = /(?:^|[/_])(?:cmd_vel\w*|cmd|commands?|setpoints?\w*|joint_trajectory|ackermann_cmd|goal_joint_\w+|\w+_cmds?|\w+_commands?|effort_controller\w*|velocity_controller\w*)(?:$|\/)/i;
const PUBLISH = /(?:create_publisher\s*(?:<[^;{}()]*>)?\s*\(|rospy\.Publisher\s*\(|\badvertise\s*<[^;{}()]*>\s*\()([^;]{0,200})/g;
const SUBSCRIBE = /(?:create_subscription\s*(?:<[^;{}()]*>)?\s*\(|rospy\.Subscriber\s*\(|\bsubscribe\s*(?:<[^;{}()]*>)?\s*\()([^;]{0,200})/g;
const LIMIT = /(?:declare_parameter|get_param(?:eter)?|param)\s*(?:<[^>]*>)?\s*\(\s*["'][^"']*(?:max|limit|rate|accel|bound|clamp)[^"']*["']/i;
const TIMEOUT = /timeout|watchdog|deadline|lifespan|stale|last_(?:cmd|command|msg|time)/i;
const firstString = (args) => /["']([^"'\n]+)["']/.exec(args)?.[1] ?? null;
const isTest = (f) => /(?:^|\/)(?:test|tests)\//.test(f);

export function reviewSource(text, file) {
  const code = withoutComments(text, file);
  const findings = [];
  const say = (m, what) => findings.push({ file, line: lineOf(code, m.index), text: what });
  for (const m of code.matchAll(PUBLISH)) {
    const topic = firstString(m[1]);
    if (topic && COMMAND_TOPIC.test(topic) && !LIMIT.test(code)) say(m, `publishes to the command topic "${topic}", and this file declares no parameter that limits its rate or its size`);
  }
  for (const m of code.matchAll(SUBSCRIBE)) {
    const topic = firstString(m[1]);
    if (topic && COMMAND_TOPIC.test(topic) && !TIMEOUT.test(code)) say(m, `listens to the command topic "${topic}", and nothing in this file stops when the commands stop coming`);
  }
  if (/\.py$/.test(file) && /\brclpy\b/.test(code)) for (const m of code.matchAll(/^[ \t]+(?:time\.)?sleep\s*\(/gm)) say(m, 'sleeps in a node: while it sleeps, no callback runs, a stop message included');
  return findings;
}

export function reviewPackage(project, base = '') {
  const found = project.kit.files(project.root, SOURCE);
  const files = own(under(found.files, base)).filter((f) => !isTest(f));
  const texts = files.map((f) => ({ f, text: read(project, f) }));
  const unread = texts.filter((t) => t.text === null).map((t) => `${t.f} cannot be read`);
  const robot = texts.filter((t) => t.text && /\b(?:rclpy|rclcpp|rospy|roscpp|ros\/ros\.h)\b/.test(t.text));
  if (!robot.length) return { unmeasured: [...unread, `no source file here uses a robot client library (rclpy, rclcpp, rospy, roscpp); ${files.length} files looked at`], findings: [], files: 0 };
  return { files: robot.length, findings: robot.flatMap((t) => reviewSource(t.text, t.f)), unmeasured: found.partial ? [...unread, 'some folders could not be read'] : unread };
}
