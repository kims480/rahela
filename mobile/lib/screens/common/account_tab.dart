import 'package:url_launcher/url_launcher.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/dash.dart';
import '../security_screen.dart';

/// Account tab shared by every role: sign-in, language, theme, feedback, sign out.
class AccountTab extends StatelessWidget {
  final String? roleLabel;
  const AccountTab({super.key, this.roleLabel});
  @override
  Widget build(BuildContext context) {
    final s = context.watch<Session>();
    return ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 28), children: [
      CalmHeader(overline: [if (roleLabel != null) t(roleLabel!), if (s.companyName.isNotEmpty) s.companyName].join(' · '), title: s.name),
      const SizedBox(height: 8),
      Group(children: [
        Row2(icon: Icons.phone_outlined, title: t('Mobile number'), sentence: '${s.user?['phone'] ?? ''}'),
        Row2(icon: Icons.shield_outlined, title: t('Sign-in and security'),
            sentence: s.user?['hasPassword'] == true ? '${t('Password on')}${s.user?['username'] != null ? ' · ${s.user!['username']}' : ''}' : t('Add a username and password'),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const SecurityScreen())),
            trailingWidget: Icon(Icons.chevron_right, color: W.muted)),
        Row2(icon: Icons.translate, title: t('Language'), sentence: L.name, onTap: L.toggle,
            trailingWidget: Icon(Icons.chevron_right, color: W.muted)),
        Row2(icon: W.dark ? Icons.dark_mode_outlined : Icons.light_mode_outlined, title: t('Appearance'),
            sentence: t(switch (themeMode.value) { ThemeMode.light => 'Light', ThemeMode.dark => 'Dark', _ => 'Same as phone' }),
            onTap: () => setThemeMode(switch (themeMode.value) { ThemeMode.system => ThemeMode.light, ThemeMode.light => ThemeMode.dark, _ => ThemeMode.system }),
            trailingWidget: Icon(Icons.chevron_right, color: W.muted)),
      ]),
      const SizedBox(height: 16),
      Group(children: [
        Row2(icon: Icons.menu_book_outlined, title: t('Guide'), sentence: t('Short animated walkthroughs of every workflow'),
            onTap: () => openGuide(s.user?['role'] as String?), trailingWidget: Icon(Icons.open_in_new, color: W.muted, size: 20)),
        Row2(icon: Icons.feedback_outlined, title: t('Feedback and problems'), sentence: t('Tell us about a problem or an idea'),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const FeedbackScreen())),
            trailingWidget: Icon(Icons.chevron_right, color: W.muted)),
      ]),
      const SizedBox(height: 16),
      Group(children: [
        Row2(icon: Icons.logout, title: t('Sign out'), sentence: t('You can sign back in with your mobile number'), onTap: s.signOut),
      ]),
    ]);
  }
}

/// In-app feedback and bug reports. Bugs go to the ops team (and to GitHub when that is switched on).
class FeedbackScreen extends StatefulWidget {
  const FeedbackScreen({super.key});
  @override
  State<FeedbackScreen> createState() => _FeedbackScreenState();
}

class _FeedbackScreenState extends State<FeedbackScreen> {
  String _kind = 'BUG';
  final _msg = TextEditingController();
  bool _busy = false;

  Future<void> _send() async {
    if (_msg.text.trim().length < 5) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t('Write a few words first.'))));
      return;
    }
    setState(() => _busy = true);
    try {
      await context.read<Session>().api.feedback(_kind, _msg.text.trim());
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t('Thank you. The team will look at it.'))));
      Navigator.pop(context);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(t('Feedback and problems'))),
        body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 24), children: [
          SegmentedButton<String>(
            segments: [
              ButtonSegment(value: 'BUG', label: Text(t('Problem')), icon: const Icon(Icons.bug_report_outlined)),
              ButtonSegment(value: 'IDEA', label: Text(t('Idea')), icon: const Icon(Icons.lightbulb_outline)),
              ButtonSegment(value: 'OTHER', label: Text(t('Other')), icon: const Icon(Icons.chat_bubble_outline)),
            ],
            selected: {_kind},
            onSelectionChanged: (v) => setState(() => _kind = v.first),
          ),
          const SizedBox(height: 16),
          TextField(controller: _msg, minLines: 6, maxLines: 12,
              decoration: InputDecoration(hintText: t(_kind == 'BUG' ? 'What happened, and what did you expect?' : 'Tell us more'))),
          const SizedBox(height: 10),
          Text(t('Phone numbers and emails are removed before a report leaves Rahelah.'), style: TextStyle(fontSize: 13, color: W.muted)),
          const SizedBox(height: 20),
          FilledButton(onPressed: _busy ? null : _send, style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), child: Text(t('Send'))),
        ]),
      );
}

/// Bottom-navigation shell used by the carrier, dispatcher and admin apps.
/// The first tab is the dashboard; it shows edge to edge under the green hero.
class RoleShell extends StatefulWidget {
  final List<(IconData, IconData, String, Widget Function(Key))> tabs;
  /// Optional centre "+" in the bottom bar.
  final void Function(BuildContext context)? onCenter;
  final String centerLabel;
  const RoleShell({super.key, required this.tabs, this.onCenter, this.centerLabel = ''});
  @override
  State<RoleShell> createState() => _RoleShellState();
}

/// Lets a tab switch to another tab (a dashboard tile opening the dispatch board).
class ShellScope extends InheritedWidget {
  final void Function(int index) go;
  const ShellScope({super.key, required this.go, required super.child});
  static void goTo(BuildContext context, int index) => context.getInheritedWidgetOfExactType<ShellScope>()?.go(index);
  @override
  bool updateShouldNotify(ShellScope old) => false;
}

class _RoleShellState extends State<RoleShell> {
  int _tab = 0;
  final _v = <int, int>{};
  void _go(int i) => setState(() { _v[i] = (_v[i] ?? 0) + 1; _tab = i; });
  @override
  Widget build(BuildContext context) => ShellScope(
        go: _go,
        child: Scaffold(
          body: IndexedStack(index: _tab, children: [
            for (var i = 0; i < widget.tabs.length; i++)
              i == 0
                  ? widget.tabs[i].$4(ValueKey('tab$i-${_v[i] ?? 0}'))
                  : SafeArea(bottom: false, child: widget.tabs[i].$4(ValueKey('tab$i-${_v[i] ?? 0}'))),
          ]),
          bottomNavigationBar: DashNavBar(
            index: _tab,
            // Re-tapping a tab (or switching to it) reloads it.
            onTap: _go,
            onCenter: widget.onCenter == null ? null : () => widget.onCenter!(context),
            centerTooltip: widget.centerLabel,
            tabs: [for (final x in widget.tabs) DashTab(x.$1, x.$2, t(x.$3))],
          ),
        ),
      );
}

/// Small pill for statuses on staff screens (carrier, dispatcher, admin). Staff scan lists, so a short label helps.
class Tag extends StatelessWidget {
  final String text;
  final Color bg, fg;
  const Tag(this.text, {super.key, required this.bg, required this.fg});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
        child: Text(text, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: fg)),
      );
}

/// Ask before something that cannot be undone.
Future<bool> confirm(BuildContext context, String title, String body, String action) async =>
    await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(title),
        content: Text(body),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(t('Cancel'))),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(action)),
        ],
      ),
    ) ??
    false;

/// A big number with a label, used on overview screens.
class Stat extends StatelessWidget {
  final String label, value;
  final String? note;
  final VoidCallback? onTap;
  const Stat(this.label, this.value, {super.key, this.note, this.onTap});
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
          decoration: cardDecoration(),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: TextStyle(fontSize: 13, color: W.muted)),
            const SizedBox(height: 4),
            FittedBox(fit: BoxFit.scaleDown, alignment: AlignmentDirectional.centerStart,
                child: Text(value, style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700, color: W.ink, letterSpacing: -.4))),
            if (note != null) Text(note!, style: TextStyle(fontSize: 12, color: W.muted), maxLines: 2, overflow: TextOverflow.ellipsis),
          ]),
        ),
      );
}

Widget statGrid(List<Widget> stats) => LayoutBuilder(builder: (c, box) {
      final w = (box.maxWidth - 10) / 2;
      return Wrap(spacing: 10, runSpacing: 10, children: [for (final s in stats) SizedBox(width: w, child: s)]);
    });



/// Opens the privacy policy on the website, in the app's language.
Future<void> openPrivacy() => launchUrl(Uri.parse('https://rahela.dandywaves.com/privacy?lang=${L.code}'), mode: LaunchMode.externalApplication);

/// Opens the animated Guide on the website, in the app's language, at the guide for this role.
Future<void> openGuide(String? role) async {
  const site = 'https://rahela.dandywaves.com';
  final staff = role == 'DISPATCHER' || role == 'ADMIN';
  final g = switch (role) { 'DRIVER' => 'driver-job', 'CARRIER_ADMIN' => 'carrier-assign', 'DISPATCHER' => 'dispatch-quote', 'ADMIN' => 'admin-overview', _ => 'shipper-request' };
  await launchUrl(Uri.parse('$site/${staff ? 'ops/guide' : 'guide'}?g=$g&lang=${L.code}'), mode: LaunchMode.externalApplication);
}
