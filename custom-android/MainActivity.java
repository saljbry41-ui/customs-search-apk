package com.sakher2027.customssearch;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;

public class MainActivity extends BridgeActivity {
    private SQLiteDatabase sqliteDb;
    private java.io.FileOutputStream activeExportFos;
    private String activeExportPath;


    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        android.os.StrictMode.setVmPolicy(new android.os.StrictMode.VmPolicy.Builder().build());
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.addJavascriptInterface(new SqliteBridge(), "AndroidSqliteBridge");
        }
    }

    @Override
    public void onDestroy() {
        if (sqliteDb != null && sqliteDb.isOpen()) {
            try { sqliteDb.close(); } catch (Exception ignored) {}
        }
        super.onDestroy();
    }

    public class SqliteBridge {
        @JavascriptInterface
        public String openDb(String path) {
            JSONObject resp = new JSONObject();
            try {
                File f = new File(path);
                if (!f.exists()) {
                    resp.put("ok", false);
                    resp.put("error", "File not found: " + path);
                    return resp.toString();
                }
                if (sqliteDb != null && sqliteDb.isOpen()) {
                    try { sqliteDb.close(); } catch (Exception ignored) {}
                }
                sqliteDb = SQLiteDatabase.openDatabase(path, null, SQLiteDatabase.OPEN_READWRITE);
                resp.put("ok", true);
                return resp.toString();
            } catch (Exception e) {
                try {
                    resp.put("ok", false);
                    resp.put("error", e.getMessage());
                } catch (Exception ignored) {}
                return resp.toString();
            }
        }

        @JavascriptInterface
        public String execSql(String sql) {
            JSONObject resp = new JSONObject();
            try {
                if (sqliteDb == null || !sqliteDb.isOpen()) {
                    resp.put("error", "Database is not open");
                    return resp.toString();
                }
                sqliteDb.execSQL(sql);
                resp.put("ok", true);
                return resp.toString();
            } catch (Exception e) {
                try { resp.put("error", e.getMessage()); } catch (Exception ignored) {}
                return resp.toString();
            }
        }

        @JavascriptInterface
        public String querySql(String sql, String paramsJson) {
            JSONArray out = new JSONArray();
            if (sqliteDb == null || !sqliteDb.isOpen()) {
                return out.toString();
            }
            Cursor cursor = null;
            try {
                JSONArray paramsArr = (paramsJson != null && !paramsJson.isEmpty())
                    ? new JSONArray(paramsJson) : new JSONArray();
                String[] args = new String[paramsArr.length()];
                for (int i = 0; i < paramsArr.length(); i++) {
                    args[i] = paramsArr.isNull(i) ? null : String.valueOf(paramsArr.get(i));
                }
                cursor = sqliteDb.rawQuery(sql, args);
                String[] colNames = cursor.getColumnNames();
                while (cursor.moveToNext()) {
                    JSONObject row = new JSONObject();
                    for (int c = 0; c < colNames.length; c++) {
                        int t = cursor.getType(c);
                        if (t == Cursor.FIELD_TYPE_NULL) {
                            row.put(colNames[c], JSONObject.NULL);
                        } else if (t == Cursor.FIELD_TYPE_INTEGER) {
                            row.put(colNames[c], cursor.getLong(c));
                        } else if (t == Cursor.FIELD_TYPE_FLOAT) {
                            row.put(colNames[c], cursor.getDouble(c));
                        } else {
                            row.put(colNames[c], cursor.getString(c));
                        }
                    }
                    out.put(row);
                }
            } catch (Exception e) {
                try {
                    JSONObject errObj = new JSONObject();
                    errObj.put("error", e.getMessage());
                    return errObj.toString();
                } catch (Exception ignored) {}
            } finally {
                if (cursor != null) {
                    try { cursor.close(); } catch (Exception ignored) {}
                }
            }
            return out.toString();
        }

        @JavascriptInterface
        public String saveFile(String path, String data, boolean isBase64) {
            JSONObject resp = new JSONObject();
            try {
                String cleanPath = path;
                if (!cleanPath.startsWith("/")) {
                    cleanPath = "/storage/emulated/0/" + cleanPath;
                }
                File outFile = new File(cleanPath);
                File parent = outFile.getParentFile();
                if (parent != null && !parent.exists()) {
                    parent.mkdirs();
                }
                byte[] bytes = isBase64
                    ? android.util.Base64.decode(data, android.util.Base64.DEFAULT)
                    : data.getBytes("UTF-8");
                java.io.FileOutputStream fos = new java.io.FileOutputStream(outFile);
                fos.write(bytes);
                fos.flush();
                fos.close();
                android.media.MediaScannerConnection.scanFile(
                    getApplicationContext(),
                    new String[]{ outFile.getAbsolutePath() },
                    null,
                    null
                );
                resp.put("ok", true);
                resp.put("uri", "file://" + outFile.getAbsolutePath());
                return resp.toString();
            } catch (Exception e) {
                try {
                    resp.put("ok", false);
                    resp.put("error", e.getMessage());
                } catch (Exception ignored) {}
                return resp.toString();
            }
        }


        @JavascriptInterface
        public String bulkInsert(String tableName, String columnsJson, String rowsJson) {
            JSONObject resp = new JSONObject();
            if (sqliteDb == null || !sqliteDb.isOpen()) {
                try { resp.put("ok", false); resp.put("error", "قاعدة البيانات مغلقة"); } catch (Exception ignored) {}
                return resp.toString();
            }
            try {
                JSONArray cols = new JSONArray(columnsJson);
                JSONArray rows = new JSONArray(rowsJson);
                StringBuilder colList = new StringBuilder();
                StringBuilder placeholders = new StringBuilder();
                for (int i = 0; i < cols.length(); i++) {
                    if (i > 0) { colList.append(","); placeholders.append(","); }
                    colList.append("\"").append(cols.getString(i).replace("\"", "\"\"")).append("\"");
                    placeholders.append("?");
                }
                String sql = "INSERT INTO \"" + tableName + "\" (" + colList + ") VALUES (" + placeholders + ")";
                android.database.sqlite.SQLiteStatement stmt = sqliteDb.compileStatement(sql);
                sqliteDb.beginTransaction();
                int inserted = 0;
                try {
                    for (int r = 0; r < rows.length(); r++) {
                        JSONArray row = rows.getJSONArray(r);
                        stmt.clearBindings();
                        for (int c = 0; c < cols.length(); c++) {
                            if (row.isNull(c)) {
                                stmt.bindNull(c + 1);
                            } else {
                                stmt.bindString(c + 1, String.valueOf(row.get(c)));
                            }
                        }
                        stmt.executeInsert();
                        inserted++;
                    }
                    sqliteDb.setTransactionSuccessful();
                } finally {
                    sqliteDb.endTransaction();
                    stmt.close();
                }
                resp.put("ok", true);
                resp.put("inserted", inserted);
                return resp.toString();
            } catch (Exception e) {
                try { resp.put("ok", false); resp.put("error", e.getMessage()); } catch (Exception ignored) {}
                return resp.toString();
            }
        }


        @JavascriptInterface
        public String openExportFile(String path) {
            JSONObject resp = new JSONObject();
            try {
                if (activeExportFos != null) {
                    try { activeExportFos.close(); } catch (Exception ignored) {}
                    activeExportFos = null;
                }
                String cleanPath = path;
                if (!cleanPath.startsWith("/")) {
                    cleanPath = "/storage/emulated/0/" + cleanPath;
                }
                File outFile = new File(cleanPath);
                File parent = outFile.getParentFile();
                if (parent != null && !parent.exists()) {
                    parent.mkdirs();
                }
                activeExportFos = new java.io.FileOutputStream(outFile, false);
                activeExportPath = outFile.getAbsolutePath();
                resp.put("ok", true);
                resp.put("path", activeExportPath);
                return resp.toString();
            } catch (Exception e) {
                try { resp.put("ok", false); resp.put("error", e.getMessage()); } catch (Exception ignored) {}
                return resp.toString();
            }
        }

        @JavascriptInterface
        public String writeExportChunk(String base64Chunk) {
            JSONObject resp = new JSONObject();
            try {
                if (activeExportFos == null) {
                    resp.put("ok", false);
                    resp.put("error", "لم يتم فتح ملف التصدير");
                    return resp.toString();
                }
                String clean = base64Chunk;
                int comma = clean.indexOf(",");
                if (comma != -1 && clean.substring(0, comma).contains("base64")) {
                    clean = clean.substring(comma + 1);
                }
                byte[] bytes = android.util.Base64.decode(clean, android.util.Base64.DEFAULT);
                activeExportFos.write(bytes);
                resp.put("ok", true);
                return resp.toString();
            } catch (Exception e) {
                try { resp.put("ok", false); resp.put("error", e.getMessage()); } catch (Exception ignored) {}
                return resp.toString();
            }
        }

        @JavascriptInterface
        public String closeExportFile() {
            JSONObject resp = new JSONObject();
            try {
                if (activeExportFos != null) {
                    activeExportFos.flush();
                    activeExportFos.close();
                    activeExportFos = null;
                }
                if (activeExportPath != null) {
                    android.media.MediaScannerConnection.scanFile(
                        getApplicationContext(),
                        new String[]{ activeExportPath },
                        null,
                        null
                    );
                }
                resp.put("ok", true);
                resp.put("path", activeExportPath);
                return resp.toString();
            } catch (Exception e) {
                try { resp.put("ok", false); resp.put("error", e.getMessage()); } catch (Exception ignored) {}
                return resp.toString();
            }
        }


        @JavascriptInterface
        public String getDbFileInfo(String path) {
            JSONObject resp = new JSONObject();
            try {
                File f = new File(path);
                if (!f.exists()) {
                    resp.put("ok", false);
                    resp.put("error", "الملف غير موجود");
                    return resp.toString();
                }
                resp.put("ok", true);
                resp.put("sizeBytes", f.length());
                resp.put("lastModified", f.lastModified());
                return resp.toString();
            } catch (Exception e) {
                try { resp.put("ok", false); resp.put("error", e.getMessage()); } catch (Exception ignored) {}
                return resp.toString();
            }
        }

        @JavascriptInterface
        public String openExternalFile(String path) {
            JSONObject resp = new JSONObject();
            try {
                File f = new File(path);
                if (!f.exists()) {
                    resp.put("ok", false);
                    resp.put("error", "الملف غير موجود");
                    return resp.toString();
                }
                String lower = path.toLowerCase();
                String mime = "*/*";
                if (lower.endsWith(".xlsx")) mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
                else if (lower.endsWith(".xls")) mime = "application/vnd.ms-excel";
                else if (lower.endsWith(".pdf")) mime = "application/pdf";
                else if (lower.endsWith(".csv")) mime = "text/csv";

                android.content.Intent intent = new android.content.Intent(android.content.Intent.ACTION_VIEW);
                intent.setDataAndType(android.net.Uri.fromFile(f), mime);
                intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(android.content.Intent.createChooser(intent, "فتح التقرير بواسطة"));
                resp.put("ok", true);
                return resp.toString();
            } catch (Exception e) {
                try { resp.put("ok", false); resp.put("error", e.getMessage()); } catch (Exception ignored) {}
                return resp.toString();
            }
        }

        @JavascriptInterface
        public String shareExternalFile(String path) {
            JSONObject resp = new JSONObject();
            try {
                File f = new File(path);
                if (!f.exists()) {
                    resp.put("ok", false);
                    resp.put("error", "الملف غير موجود");
                    return resp.toString();
                }
                android.content.Intent intent = new android.content.Intent(android.content.Intent.ACTION_SEND);
                intent.setType("*/*");
                intent.putExtra(android.content.Intent.EXTRA_STREAM, android.net.Uri.fromFile(f));
                intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(android.content.Intent.createChooser(intent, "مشاركة التقرير"));
                resp.put("ok", true);
                return resp.toString();
            } catch (Exception e) {
                try { resp.put("ok", false); resp.put("error", e.getMessage()); } catch (Exception ignored) {}
                return resp.toString();
            }
        }

    }
}
