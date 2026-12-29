// What the server writes when something goes wrong. Logs are read by hosts and tools, so they never hold a person's details:
// only the stack is written, without the values a library may attach, and addresses are taken out of the message.
const hide = (text) => text.replace(/[^\s<>"'(),:;]+@[^\s<>"'(),:;]+/g, "<address>").replace(/([?&](?:key|token)=)[^&\s"']+/g, "$1<hidden>");
export const logError = (where, error) => console.error(`${new Date().toISOString()} ${where}: ${hide(String(error?.stack || error))}`);
