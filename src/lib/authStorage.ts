import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * No Windows o AsyncStorage é o localStorage da WebView, e a sessão fica lá. No
 * iPhone é o `authStorage.native.ts` (o Keychain).
 */
export const authStorage = AsyncStorage;
