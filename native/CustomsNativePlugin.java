package com.sakher.customssearch;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Date;
import java.util.Locale;

@CapacitorPlugin(name = "CustomsNative")
public class CustomsNativePlugin extends Plugin {

    private SQLiteDatabase db;
    private String currentDbPath = "";
    private WebView printWebView;

    @PluginMethod
    public void ensurePermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            if (!Environment.isExternalStorageManager()) {
                try {
                    Intent intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                    intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                    getActivity().startActivity(intent);
                } catch (Exception e) {
                    Intent intent = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                    getActivity().startActivity(intent);
                }
                JSObject ret = new JSObject();
                ret.put("granted", false);
                call.resolve(ret);
                return;
            }
        } else {
            if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.WRITE_EXTERNAL_STORAGE)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(getActivity(),
                        new String[]{Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE}, 1001);
            }
        }
        JSObject ret = new JSObject();
        ret.put("granted", true);
        call.resolve(ret);
    }

    private synchronized SQLiteDatabase getDatabase(String dbPath) throws Exception {
        if (db != null && db.isOpen() && dbPath.equals(currentDbPath)) {
            return db;
        }
        if (db != null && db.isOpen()) {
            db.close();
        }
        File f = new File(dbPath);
        if (!f.exists()) {
            throw new Exception("ملف قاعدة البيانات غير موجود في المسار: " + dbPath);
        }
        db = SQLiteDatabase.openDatabase(dbPath, null, SQLiteDatabase.OPEN_READWRITE);
        currentDbPath = dbPath;
        return db;
    }

    @PluginMethod
    public void getFileInfo(PluginCall call) {
        String filePath = call.getString("filePath", "");
        File f = new File(filePath);
        JSObject ret = new JSObject();
        ret.put("exists", f.exists() && f.isFile());
        ret.put("path", filePath);
        if (f.exists() && f.isFile()) {
            ret.put("sizeBytes", f.length());
            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US);
            ret.put("lastModified", sdf.format(new Date(f.lastModified())));
        } else {
            ret.put("sizeBytes", 0);
            ret.put("lastModified", "-");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void executeSql(PluginCall call) {
        String dbPath = call.getString("dbPath");
        String sql = call.getString("sql");
        JSArray paramsArr = call.getArray("params", new JSArray());

        try {
            SQLiteDatabase database = getDatabase(dbPath);
            String[] selectionArgs = new String[paramsArr.length()];
            for (int i = 0; i < paramsArr.length(); i++) {
                Object val = paramsArr.get(i);
                selectionArgs[i] = val == null ? "" : String.valueOf(val);
            }

            String upperSql = sql.trim().toUpperCase();
            if (upperSql.startsWith("SELECT") || upperSql.startsWith("PRAGMA")) {
                JSArray rows = new JSArray();
                try (Cursor cursor = database.rawQuery(sql, selectionArgs)) {
                    String[] colNames = cursor.getColumnNames();
                    while (cursor.moveToNext()) {
                        JSObject rowObj = new JSObject();
                        for (int i = 0; i < colNames.length; i++) {
                            int type = cursor.getType(i);
                            if (type == Cursor.FIELD_TYPE_NULL) rowObj.put(colNames[i], null);
                            else if (type == Cursor.FIELD_TYPE_INTEGER) rowObj.put(colNames[i], cursor.getLong(i));
                            else if (type == Cursor.FIELD_TYPE_FLOAT) rowObj.put(colNames[i], cursor.getDouble(i));
                            else if (type == Cursor.FIELD_TYPE_STRING) rowObj.put(colNames[i], cursor.getString(i));
                            else rowObj.put(colNames[i], "");
                        }
                        rows.put(rowObj);
                    }
                }
                JSObject ret = new JSObject();
                ret.put("rows", rows);
                call.resolve(ret);
            } else {
                if (selectionArgs.length > 0) database.execSQL(sql, selectionArgs);
                else database.execSQL(sql);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            }
        } catch (Exception e) {
            call.reject("SQLite Error: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void listDirs(PluginCall call) {
        String reqPath = call.getString("path", "");
        String defaultDir = call.getString("defaultDir", "/storage/emulated/0");
        File dir = (reqPath != null && !reqPath.isEmpty()) ? new File(reqPath) : new File(defaultDir);

        if (!dir.exists()) dir.mkdirs();
        if (!dir.exists() || !dir.isDirectory()) dir = new File("/storage/emulated/0");

        JSArray dirsArr = new JSArray();
        File[] files = dir.listFiles();
        if (files != null) {
            Arrays.sort(files, Comparator.comparing(f -> f.getName().toLowerCase()));
            for (File f : files) {
                if (f.isDirectory() && !f.getName().startsWith(".")) {
                    JSObject item = new JSObject();
                    item.put("name", f.getName());
                    item.put("path", f.getAbsolutePath());
                    dirsArr.put(item);
                }
            }
        }

        JSObject ret = new JSObject();
        ret.put("current_path", dir.getAbsolutePath());
        ret.put("parent_path", dir.getParent() != null ? dir.getParent() : "");
        ret.put("dirs", dirsArr);
        call.resolve(ret);
    }

    @PluginMethod
    public void writeFileBase64(PluginCall call) {
        String dirPath = call.getString("dirPath");
        String fileName = call.getString("fileName");
        String base64Data = call.getString("base64");

        try {
            File dir = new File(dirPath);
            if (!dir.exists()) dir.mkdirs();
            File outFile = new File(dir, fileName);
            byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("filePath", outFile.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Write File Error: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void readFileBase64(PluginCall call) {
        String filePath = call.getString("filePath");
        try {
            File file = new File(filePath);
            if (!file.exists()) {
                JSObject ret = new JSObject();
                ret.put("exists", false);
                call.resolve(ret);
                return;
            }
            byte[] bytes = new byte[(int) file.length()];
            try (FileInputStream fis = new FileInputStream(file)) {
                fis.read(bytes);
            }
            JSObject ret = new JSObject();
            ret.put("exists", true);
            ret.put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Read File Error: " + e.getMessage(), e);
        }
    }

    private String getMimeType(String path) {
        String ext = MimeTypeMap.getFileExtensionFromUrl(path);
        if (ext == null || ext.isEmpty()) {
            int dot = path.lastIndexOf('.');
            if (dot >= 0) ext = path.substring(dot + 1).toLowerCase();
        }
        if ("xlsx".equalsIgnoreCase(ext)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if ("pdf".equalsIgnoreCase(ext)) return "application/pdf";
        String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        return mime != null ? mime : "*/*";
    }

    @PluginMethod
    public void openFile(PluginCall call) {
        String filePath = call.getString("filePath", "");
        try {
            File file = new File(filePath);
            if (!file.exists()) {
                call.reject("الملف غير موجود");
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, getMimeType(filePath));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(Intent.createChooser(intent, "فتح التقرير بواسطة"));
            call.resolve();
        } catch (Exception e) {
            call.reject("تعذر فتح الملف: " + e.getMessage());
        }
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        String filePath = call.getString("filePath", "");
        try {
            File file = new File(filePath);
            if (!file.exists()) {
                call.reject("الملف غير موجود");
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType(getMimeType(filePath));
            intent.putExtra(Intent.EXTRA_STREAM, uri);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(intent, "مشاركة التقرير"));
            call.resolve();
        } catch (Exception e) {
            call.reject("تعذر مشاركة الملف: " + e.getMessage());
        }
    }

    @PluginMethod
    public void printHtmlToPdf(PluginCall call) {
        String html = call.getString("html", "");
        String jobName = call.getString("jobName", "Customs_Report");
        getActivity().runOnUiThread(() -> {
            try {
                printWebView = new WebView(getContext());
                printWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                        return false;
                    }
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        PrintManager printManager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                        PrintDocumentAdapter printAdapter = view.createPrintDocumentAdapter(jobName);
                        PrintAttributes attrs = new PrintAttributes.Builder()
                                .setMediaSize(PrintAttributes.MediaSize.ISO_A4.asLandscape())
                                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                                .build();
                        printManager.print(jobName, printAdapter, attrs);
                    }
                });
                printWebView.loadDataWithBaseURL(null, html, "text/html; charset=UTF-8", "UTF-8", null);
                JSObject ret = new JSObject();
                ret.put("success", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Print PDF Error: " + e.getMessage());
            }
        });
    }

    // --- DYNAMIC_FILE_BROWSER_START ---
    @PluginMethod
    public void listDirectory(PluginCall call) {
        try {
            String reqPath = call.getString("path", "");
            File dir;
            if (reqPath == null || reqPath.trim().isEmpty()) {
                dir = Environment.getExternalStorageDirectory();
            } else {
                dir = new File(reqPath);
            }
            if (!dir.exists() || !dir.isDirectory()) {
                dir = Environment.getExternalStorageDirectory();
            }

            File[] files = dir.listFiles();
            JSArray items = new JSArray();
            if (files != null) {
                Arrays.sort(files, (a, b) -> {
                    if (a.isDirectory() && !b.isDirectory()) return -1;
                    if (!a.isDirectory() && b.isDirectory()) return 1;
                    return a.getName().compareToIgnoreCase(b.getName());
                });
                for (File f : files) {
                    if (f.getName().startsWith(".")) continue;
                    JSObject item = new JSObject();
                    item.put("name", f.getName());
                    item.put("path", f.getAbsolutePath());
                    item.put("isDirectory", f.isDirectory());
                    items.put(item);
                }
            }

            JSObject ret = new JSObject();
            ret.put("currentPath", dir.getAbsolutePath());
            ret.put("parentPath", dir.getParent() != null ? dir.getParent() : dir.getAbsolutePath());
            ret.put("items", items);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("فشل قراءة المجلد: " + e.getMessage());
        }
    }

    @PluginMethod
    public void createDirectory(PluginCall call) {
        try {
            String parentPath = call.getString("parentPath", "");
            String folderName = call.getString("folderName", "").trim();
            if (folderName.isEmpty()) {
                call.reject("يرجى كتابة اسم المجلد");
                return;
            }
            File parent = (parentPath == null || parentPath.trim().isEmpty())
                ? Environment.getExternalStorageDirectory()
                : new File(parentPath);
            File newDir = new File(parent, folderName);
            boolean created = newDir.exists() || newDir.mkdirs();
            JSObject ret = new JSObject();
            ret.put("success", created);
            ret.put("path", newDir.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("فشل إنشاء المجلد: " + e.getMessage());
        }
    }
    // --- DYNAMIC_FILE_BROWSER_END ---


    @PluginMethod
    public void bulkInsert(PluginCall call) {
        String dbPath = call.getString("dbPath");
        String sql = call.getString("sql");
        org.json.JSONArray rowsArr = call.getData().optJSONArray("rows");

        if (dbPath == null || dbPath.trim().isEmpty() || sql == null || sql.trim().isEmpty()) {
            call.reject("dbPath and sql are required");
            return;
        }
        if (rowsArr == null) {
            rowsArr = new org.json.JSONArray();
        }

        SQLiteDatabase database = null;
        SQLiteStatement stmt = null;
        boolean txStarted = false;
        int inserted = 0;

        try {
            database = getDatabase(dbPath);
            database.beginTransaction();
            txStarted = true;
            stmt = database.compileStatement(sql);

            for (int r = 0; r < rowsArr.length(); r++) {
                org.json.JSONArray rowParams = rowsArr.optJSONArray(r);
                if (rowParams == null) continue;
                stmt.clearBindings();
                for (int c = 0; c < rowParams.length(); c++) {
                    if (rowParams.isNull(c)) {
                        stmt.bindNull(c + 1);
                    } else {
                        stmt.bindString(c + 1, String.valueOf(rowParams.opt(c)));
                    }
                }
                stmt.executeInsert();
                inserted++;
            }

            database.setTransactionSuccessful();
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("inserted", inserted);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("bulkInsert failed: " + e.getMessage(), e);
        } finally {
            if (stmt != null) {
                try { stmt.close(); } catch (Exception ignored) {}
            }
            if (txStarted && database != null) {
                try { database.endTransaction(); } catch (Exception ignored) {}
            }
        }
    }

}
