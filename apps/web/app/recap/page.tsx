import { redirect } from 'next/navigation';

export default function RecapIndexPage() {
  redirect(`/recap/${new Date().getUTCFullYear()}`);
}
