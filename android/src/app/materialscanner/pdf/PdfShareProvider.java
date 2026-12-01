package app.materialscanner.pdf;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.UUID;

public final class PdfShareProvider extends ContentProvider {
      private static final String AUTHORITY = "app.materialscanner.pdf.share";

    static Uri stage(Context context, String name, byte[] pdf) throws IOException {
              File folder = new File(context.getCacheDir(), "shared-pdfs");
              if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Cannot create cache");
              String id = UUID.randomUUID().toString();
              File file = new File(folder, id + ".pdf");
              try (FileOutputStream output = new FileOutputStream(file)) {
                            output.write(pdf);
              } catch (IOException failure) {
                            file.delete();
                            throw failure;
              }
              return new Uri.Builder().scheme("content").authority(AUTHORITY)
                            .appendPath(id).appendPath(name).build();
    }

    @Override
      public boolean onCreate() { return true; }

    @Override
      public String getType(Uri uri) { return "application/pdf"; }

    private File locate(Uri uri) throws FileNotFoundException {
              List<String> segments = uri.getPathSegments();
              if (!AUTHORITY.equals(uri.getAuthority()) || segments.size() != 2 ||
                              !segments.get(0).matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")) {
                            throw new FileNotFoundException("Invalid PDF URI");
              }
              File file = new File(new File(getContext().getCacheDir(), "shared-pdfs"), segments.get(0) + ".pdf");
              if (!file.isFile()) throw new FileNotFoundException("PDF no longer available");
              return file;
    }

    @Override
      public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
                if (!"r".equals(mode)) throw new FileNotFoundException("Read-only PDF");
                return ParcelFileDescriptor.open(locate(uri), ParcelFileDescriptor.MODE_READ_ONLY);
      }

    @Override
      public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
                String[] columns = projection == null
                              ? new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE } : projection;
                MatrixCursor cursor = new MatrixCursor(columns);
                try {
                              File file = locate(uri);
                              Object[] row = new Object[columns.length];
                              for (int i = 0; i < columns.length; i++) {
                                                if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) row[i] = uri.getLastPathSegment();
                                                if (OpenableColumns.SIZE.equals(columns[i])) row[i] = file.length();
                              }
                              cursor.addRow(row);
                } catch (FileNotFoundException ignored) { }
                return cursor;
      }

    @Override
      public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }

    @Override
      public int delete(Uri uri, String selection, String[] args) { throw new UnsupportedOperationException(); }

    @Override
      public int update(Uri uri, ContentValues values, String selection, String[] args) { throw new UnsupportedOperationException(); }
}
