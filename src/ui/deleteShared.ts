import { Alert } from 'react-native';

import { attempt } from '@/social/attempt';

import { ACCOUNT_PROBLEMS } from './messages';

/**
 * Removes the copy that friends see and then deletes here. If the server cannot be reached,
 * the person decides whether to delete on this phone only.
 */
export async function deleteWithShared(
  unshare: () => Promise<void>,
  deleteHere: () => Promise<void>,
): Promise<void> {
  const problem = await attempt(unshare);
  if (!problem) return deleteHere();
  Alert.alert(
    'Friends may still see it',
    `${ACCOUNT_PROBLEMS[problem]} Nothing is deleted yet. If you delete here only, you can still stop sharing on the Friends tab later.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete here only',
        style: 'destructive',
        onPress: () => {
          deleteHere().catch(() => Alert.alert('Not deleted', 'Something went wrong. Please try again.'));
        },
      },
    ],
  );
}
