import { redirect } from 'next/navigation'

/** The admin section has no page of its own; start on All loans. */
export default function AdminPage() {
  redirect('/admin/loans')
}
