import { notifications, type NotificationData } from '@mantine/notifications';

type NotifyOptions = Omit<NotificationData, 'message' | 'color'>;

/**
 * Show a toast. Needs the notifications outlet, which `GraphweaverUIProvider` renders by default.
 * Each call returns the notification id, which `notify.dismiss` accepts.
 */
export const notify = {
	success: (message: React.ReactNode, options?: NotifyOptions) =>
		notifications.show({ autoClose: 6_000, ...options, message, color: 'green' }),
	error: (message: React.ReactNode, options?: NotifyOptions) =>
		// Errors stay until dismissed so they can be read and copied.
		notifications.show({ autoClose: false, ...options, message, color: 'red' }),
	info: (message: React.ReactNode, options?: NotifyOptions) =>
		notifications.show({ autoClose: 6_000, ...options, message }),
	dismiss: (id: string) => notifications.hide(id),
};
