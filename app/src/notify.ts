import * as Notifications from 'expo-notifications';
import { Platform, Vibration } from 'react-native';

if (Platform.OS !== 'web') Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function setupNotifications() {
  if (Platform.OS === 'web') return;
  await Notifications.requestPermissionsAsync().catch(() => {});
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('alerts', {
      name: 'Safety alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 250, 500],
    });
  }
}

export function notify(title: string, body: string) {
  if (Platform.OS === 'web') return;
  Vibration.vibrate([0, 600, 300, 600, 300, 600]);
  Notifications.scheduleNotificationAsync({
    content: { title, body, sound: true },
    trigger: Platform.OS === 'android' ? { channelId: 'alerts' } : null,
  }).catch(() => {});
}
