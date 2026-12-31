import { CONTACT } from '@/lib/site';

export default function Contact() {
  return (
    <>
      <h1>Contact</h1>
      {Object.entries(CONTACT).map(([k, v]) => <p key={k}><strong>{k}:</strong> {v}</p>)}
    </>
  );
}
