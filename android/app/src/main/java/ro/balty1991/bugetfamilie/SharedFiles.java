package ro.balty1991.bugetfamilie;

import android.net.Uri;
import java.util.ArrayList;
import java.util.List;

/**
 * Fișierele partajate către BonAI din alte aplicații (WhatsApp, Gmail, galerie):
 * MainActivity le reține din intent, iar pluginul le dă paginii o singură dată,
 * când pagina le cere. La pornire rece pagina nu există încă, deci nimic nu se
 * împinge spre ea — exact ca la acțiunile rapide de pe widget.
 */
final class SharedFiles {
  private static final List<Uri> PENDING = new ArrayList<>();
  private static final int MAX_FILES = 6;

  private SharedFiles() {}

  static synchronized void offer(List<Uri> uris) {
    for (Uri uri : uris) {
      if (uri == null) continue;
      if (!PENDING.contains(uri)) PENDING.add(uri);
      while (PENDING.size() > MAX_FILES) PENDING.remove(0);
    }
  }

  static synchronized List<Uri> drain() {
    final List<Uri> out = new ArrayList<>(PENDING);
    PENDING.clear();
    return out;
  }

  static synchronized boolean hasPending() {
    return !PENDING.isEmpty();
  }
}
