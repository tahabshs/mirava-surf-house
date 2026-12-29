import { useT } from "../i18n/index.jsx";
import { EmailForm, useEmailForm } from "./EmailForm.jsx";

export default function ContactForm() {
  const { t } = useT();
  const f = t.contact.f;
  const form = useEmailForm({
    fields: [
      { name: "name", label: f.name, autoComplete: "name", half: true },
      { name: "email", label: f.email, type: "email", autoComplete: "email", half: true },
      { name: "subject", label: f.subject },
      { name: "message", label: f.message, rows: 3 },
    ],
    subject: (v) => `Message du site : ${v.subject.trim()}`,
  });
  return <EmailForm form={form} />;
}
