package com.sakher.customssearch;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.util.Base64;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.Arrays;
import java.util.Comparator;

@CapacitorPlugin(name = "CustomsNative")
public class CustomsNativePlugin extends Plugin {

    private SQLiteDatabase db;
    private String currentDbPath = "";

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
                            if (type == Cursor.FIELD_TYPE_NULL) {
                                rowObj.put(colNames[i], null);
                            } else if (type == Cursor.FIELD_TYPE_INTEGER) {
                                rowObj.put(colNames[i], cursor.getLong(i));
                            } else if (type == Cursor.FIELD_TYPE_FLOAT) {
                                rowObj.put(colNames[i], cursor.getDouble(i));
                            } else if (type == Cursor.FIELD_TYPE_STRING) {
                                rowObj.put(colNames[i], cursor.getString(i));
                            } else {
                                rowObj.put(colNames[i], "");
                            }
                        }
                        rows.put(rowObj);
                    }
                }
                JSObject ret = new JSObject();
                ret.put("rows", rows);
                call.resolve(ret);
            } else {
                if (selectionArgs.length > 0) {
                    database.execSQL(sql, selectionArgs);
                } else {
                    database.execSQL(sql);
                }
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

        if (!dir.exists()) {
            dir.mkdirs();
        }
        if (!dir.exists() || !dir.isDirectory()) {
            dir = new File("/storage/emulated/0");
        }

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

        String parentPath = dir.getParent() != null ? dir.getParent() : "";
        JSObject ret = new JSObject();
        ret.put("current_path", dir.getAbsolutePath());
        ret.put("parent_path", parentPath);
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
            if (!dir.exists()) {
                dir.mkdirs();
            }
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
}
