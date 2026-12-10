import 'package:chord/upgrade.dart';
import 'package:test/test.dart';

import 'upgrade_brew_test.dart' as fixture;

void main() {
  group('tester CHD-658: upgrades behind both Homebrew layouts', () {
    for (final layout in ['bin', 'libexec']) {
      for (final force in [false, true]) {
        test(
          '$layout binary ${force ? 'reinstalls' : 'upgrades'} via brew',
          () async {
            final brew = fixture.Brew();
            final result = await fixture.brewUpgrade(
              UpgradeRequest(force: force),
              runner: brew,
              path: '/fixture/Cellar/chord/0.54.0/$layout/chord',
            );
            expect(result.code, 0);
            expect(result.stderr, isEmpty);
            expect(result.stdout, contains('from version 0.54.0 to 0.55.0'));
            expect(brew.ran, [
              ['brew', force ? 'reinstall' : 'upgrade', 'ikatsuba/tap/chord'],
              ['brew', 'list', '--versions', 'chord'],
            ]);
          },
        );
      }
    }
  });
}
