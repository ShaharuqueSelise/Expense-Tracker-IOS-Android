import { Redirect } from 'expo-router';

/** Placeholder route behind the centre "+" button; it is never shown. */
export default function AddTab() {
  return <Redirect href="/quick-add" />;
}
