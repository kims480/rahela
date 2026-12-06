import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../i18n.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets/common.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});
  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  int _v = 0;
  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Scaffold(
      appBar: AppBar(title: Text(t('Notifications')), actions: [
        TextButton(onPressed: () async { await api.readAllNotifications(); setState(() => _v++); }, child: Text(t('Mark all read'))),
      ]),
      body: Loader<Map<String, dynamic>>(
        key: ValueKey(_v),
        load: api.notifications,
        builder: (context, data, reload) {
          final items = data['items'] as List;
          if (items.isEmpty) return const Center(child: Text('No notifications', style: TextStyle(color: W.muted)));
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView.separated(
              itemCount: items.length,
              separatorBuilder: (_, _) => const Divider(height: 1),
              itemBuilder: (_, i) {
                final n = items[i];
                final unread = n['readAt'] == null;
                return ListTile(
                  tileColor: unread ? const Color(0xFFFFF9EF) : Colors.white,
                  leading: Icon(unread ? Icons.circle : Icons.circle_outlined, size: 10, color: unread ? W.amber : W.line),
                  title: Text(n['title'], style: TextStyle(fontWeight: unread ? FontWeight.w700 : FontWeight.w500, fontSize: 14)),
                  subtitle: Text('${n['body']}\n${dayTime(DateTime.tryParse(n['createdAt'])?.toLocal())}'),
                  isThreeLine: true,
                  onTap: () async { await api.readNotification(n['id']); setState(() => _v++); },
                );
              },
            ),
          );
        },
      ),
    );
  }
}

/// Bell icon with unread count; refreshes when the screen rebuilds.
class NotificationBell extends StatefulWidget {
  final Color color;
  const NotificationBell({super.key, this.color = Colors.white});
  @override
  State<NotificationBell> createState() => _NotificationBellState();
}

class _NotificationBellState extends State<NotificationBell> {
  int _unread = 0;
  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await context.read<Session>().api.notifications();
      if (mounted) setState(() => _unread = d['unread'] ?? 0);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: t('Notifications'),
        onPressed: () async {
          await Navigator.push(context, MaterialPageRoute(builder: (_) => const NotificationsScreen()));
          _load();
        },
        icon: Badge(
          isLabelVisible: _unread > 0,
          label: Text('$_unread'),
          backgroundColor: W.amber,
          textColor: W.onAmber,
          child: Icon(Icons.notifications_none, color: widget.color),
        ),
      );
}
