package com.customs.unified;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.itextpdf.io.font.PdfEncodings;
import com.itextpdf.io.font.constants.StandardFonts;
import com.itextpdf.kernel.colors.ColorConstants;
import com.itextpdf.kernel.colors.DeviceRgb;
import com.itextpdf.kernel.font.PdfFont;
import com.itextpdf.kernel.font.PdfFontFactory;
import com.itextpdf.kernel.geom.PageSize;
import com.itextpdf.kernel.pdf.PdfDocument;
import com.itextpdf.kernel.pdf.PdfWriter;
import com.itextpdf.layout.Document;
import com.itextpdf.layout.element.Cell;
import com.itextpdf.layout.element.Paragraph;
import com.itextpdf.layout.element.Table;
import com.itextpdf.layout.properties.BaseDirection;
import com.itextpdf.layout.properties.TextAlignment;
import com.itextpdf.layout.properties.UnitValue;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@CapacitorPlugin(name = "CustomsNative")
public class CustomsNativePlugin extends Plugin {

    public static final String DB_PATH = "/storage/emulated/0/Sakher2027/2027/costoms.db";
    public static final String COUNTRIES_PATH = "/storage/emulated/0/Sakher2027/2027/countries.txt";
    public static final String SAVE_DIR = "/storage/emulated/0/Sakher2027/2027/تقارير نتايج البحث";
    public static final String FONT_PATH = "/storage/emulated/0/Bas/Fonts/Amiri-1.001/Amiri-1.001/Amiri-Regular.ttf";
    private static final int EXPORT_BATCH_SIZE = 200;

    private synchronized SQLiteDatabase openDb() throws Exception {
        File dbFile = new File(DB_PATH);
        if (!dbFile.exists()) {
            throw new Exception("قاعدة البيانات غير موجودة في المسار: " + DB_PATH);
        }
        return SQLiteDatabase.openDatabase(DB_PATH, null, SQLiteDatabase.OPEN_READWRITE);
    }

    private String resolveTableName(SQLiteDatabase db) {
        Cursor c = null;
        try {
            c = db.rawQuery("SELECT name FROM sqlite_master WHERE type='table' AND name != 'sqlite_sequence'", null);
            List<String> tables = new ArrayList<>();
            while (c.moveToNext()) {
                tables.add(c.getString(0));
            }
            if (tables.contains("users")) return "users";
            if (!tables.isEmpty()) return tables.get(0);
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.close();
        }
        return "users";
    }

    private Set<String> getExistingColumns(SQLiteDatabase db, String tableName) {
        Set<String> cols = new HashSet<>();
        Cursor c = null;
        try {
            c = db.rawQuery("PRAGMA table_info(\"" + tableName + "\")", null);
            while (c.moveToNext()) {
                cols.add(c.getString(1));
            }
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.close();
        }
        return cols;
    }

    @PluginMethod
    public void ensureIndexes(PluginCall call) {
        SQLiteDatabase db = null;
        try {
            db = openDb();
            String t = resolveTableName(db);
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_statement_date ON \"" + t + "\"(\"تاريخ البيان\");");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_statement_no ON \"" + t + "\"(\"رقم البيان\");");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_barcode ON \"" + t + "\"(\"الباركود\");");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_tariff ON \"" + t + "\"(\"البند التعريفي\");");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_importer ON \"" + t + "\"(\"المستورد\");");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_origin ON \"" + t + "\"(\"المنشأ\");");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_center ON \"" + t + "\"(\"المركز\");");

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("table", t);
            ret.put("fontExists", new File(FONT_PATH).exists());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        } finally {
            if (db != null && db.isOpen()) db.close();
        }
    }

    @PluginMethod
    public void getTableColumns(PluginCall call) {
        SQLiteDatabase db = null;
        try {
            db = openDb();
            String t = resolveTableName(db);
            Set<String> cols = getExistingColumns(db, t);
            JSArray arr = new JSArray();
            for (String col : cols) arr.put(col);
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("columns", arr);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        } finally {
            if (db != null && db.isOpen()) db.close();
        }
    }

    @PluginMethod
    public void getUniqueColumnValues(PluginCall call) {
        String columnName = call.getString("column", "");
        String queryText = call.getString("query", "");
        SQLiteDatabase db = null;
        Cursor c = null;
        try {
            db = openDb();
            String t = resolveTableName(db);
            Set<String> cols = getExistingColumns(db, t);
            JSArray items = new JSArray();
            if (cols.contains(columnName)) {
                String sql;
                String[] args;
                if (queryText != null && !queryText.trim().isEmpty()) {
                    sql = "SELECT DISTINCT \"" + columnName + "\" FROM \"" + t + "\" " +
                          "WHERE \"" + columnName + "\" IS NOT NULL AND TRIM(\"" + columnName + "\") != '' " +
                          "AND \"" + columnName + "\" LIKE ? ORDER BY \"" + columnName + "\" ASC LIMIT 100";
                    args = new String[]{"%" + queryText.trim() + "%"};
                } else {
                    sql = "SELECT DISTINCT \"" + columnName + "\" FROM \"" + t + "\" " +
                          "WHERE \"" + columnName + "\" IS NOT NULL AND TRIM(\"" + columnName + "\") != '' " +
                          "ORDER BY \"" + columnName + "\" ASC LIMIT 100";
                    args = new String[]{};
                }
                c = db.rawQuery(sql, args);
                while (c.moveToNext()) {
                    String val = c.getString(0);
                    if (val != null && !val.trim().isEmpty()) {
                        items.put(val.trim());
                    }
                }
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("items", items);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        } finally {
            if (c != null) c.close();
            if (db != null && db.isOpen()) db.close();
        }
    }

    private String resolveRsColumn(SQLiteDatabase db, String tableName) {
        Set<String> cols = getExistingColumns(db, tableName);
        List<String> candidates = Arrays.asList("ر.ض.للمستورد", "رقم ضريبة المستورد", "الرقم الضريبي", "ر.ض", "ر.ص");
        for (String cand : candidates) {
            if (cols.contains(cand)) return cand;
        }
        return "ر.ض.للمستورد";
    }

    private String normalizeAr(String text, boolean removeSpaces) {
        if (text == null) return "";
        String s = text.replaceAll("[إأآ]", "ا")
                       .replace("ة", "ه")
                       .replace("ى", "ي")
                       .replaceAll("[\\u064B-\\u065F\\u0670]", "");
        if (removeSpaces) {
            s = s.replaceAll("[-/\\\\:;،؛]", "").replace(" ", "");
        } else {
            s = s.replaceAll("[-/\\\\:;،؛]", " ").trim().replaceAll("\\s+", " ");
        }
        return s.toLowerCase();
    }

    private String buildWhereClause(JSONObject criteria, List<String> params, SQLiteDatabase db, String tableName) throws Exception {
        List<String> conds = new ArrayList<>();
        conds.add("1=1");

        String barcode = criteria.optString("barcode", "").trim();
        if (!barcode.isEmpty()) {
            if (barcode.matches("\\d+") && barcode.length() == 13) {
                conds.add("\"الباركود\" = ?");
                params.add(barcode);
            } else {
                conds.add("\"الباركود\" LIKE ?");
                params.add("%" + barcode + "%");
            }
        }

        String stmtNo = criteria.optString("statement_no", "").trim();
        if (!stmtNo.isEmpty()) {
            String digits = stmtNo.replaceAll("\\D+", "");
            if (!digits.isEmpty()) {
                conds.add("(\"رقم البيان\" = ? OR \"رقم البيان\" = ? OR \"رقم البيان\" = ?)");
                params.add(digits);
                params.add("C" + digits);
                params.add("c" + digits);
            } else {
                conds.add("\"رقم البيان\" = ?");
                params.add(stmtNo);
            }
        }

        String brand = criteria.optString("brand", "").trim();
        if (!brand.isEmpty()) {
            conds.add("\"الماركة\" LIKE ?");
            params.add("%" + brand + "%");
        }

        String tariff = criteria.optString("tariff", "").trim();
        if (!tariff.isEmpty()) {
            conds.add("\"البند التعريفي\" LIKE ?");
            params.add(tariff + "%");
        }

        String stmtYear = criteria.optString("statement_year", "").trim();
        if (!stmtYear.isEmpty()) {
            conds.add("(CASE WHEN typeof(\"تاريخ البيان\") = 'integer' THEN strftime('%Y', \"تاريخ البيان\", 'unixepoch') ELSE strftime('%Y', REPLACE(\"تاريخ البيان\", '/', '-')) END) = ?");
            params.add(stmtYear);
        }

        String rawDesc = criteria.optString("description", "");
        if (rawDesc != null && !rawDesc.isEmpty()) {
            String termsStr = rawDesc;
            String matchMode = "AND";
            String exclusionStr = "";
            if (rawDesc.contains("|||")) {
                String[] parts = rawDesc.split("\\|\\|\\|", -1);
                termsStr = parts.length > 0 ? parts[0] : "";
                matchMode = (parts.length > 1 && !parts[1].isEmpty()) ? parts[1] : "AND";
                exclusionStr = parts.length > 2 ? parts[2] : "";
            }
            List<String> termConds = new ArrayList<>();
            for (String t : termsStr.split(",")) {
                String nt = normalizeAr(t.trim(), false);
                if (!nt.isEmpty()) {
                    termConds.add("\"وصف البضاعه\" LIKE ?");
                    params.add("%" + nt + "%");
                }
            }
            if (!termConds.isEmpty()) {
                String joiner = "OR".equalsIgnoreCase(matchMode) ? " OR " : " AND ";
                conds.add("(" + String.join(joiner, termConds) + ")");
            }
            for (String e : exclusionStr.split(",")) {
                String ne = normalizeAr(e.trim(), false);
                if (!ne.isEmpty()) {
                    conds.add("\"وصف البضاعه\" NOT LIKE ?");
                    params.add("%" + ne + "%");
                }
            }
        }

        String fromDate = criteria.optString("from_date", "").trim();
        if (!fromDate.isEmpty()) {
            conds.add("(CASE WHEN typeof(\"تاريخ البيان\") = 'integer' THEN strftime('%Y-%m-%d', \"تاريخ البيان\", 'unixepoch') ELSE REPLACE(\"تاريخ البيان\", '/', '-') END) >= ?");
            params.add(fromDate);
        }

        String toDate = criteria.optString("to_date", "").trim();
        if (!toDate.isEmpty()) {
            conds.add("(CASE WHEN typeof(\"تاريخ البيان\") = 'integer' THEN strftime('%Y-%m-%d', \"تاريخ البيان\", 'unixepoch') ELSE REPLACE(\"تاريخ البيان\", '/', '-') END) <= ?");
            params.add(toDate);
        }

        JSONArray chapters = criteria.optJSONArray("chapter");
        if (chapters != null && chapters.length() > 0) {
            List<String> chConds = new ArrayList<>();
            for (int i = 0; i < chapters.length(); i++) {
                String ch = chapters.optString(i, "").trim();
                if (!ch.isEmpty()) {
                    chConds.add("\"البند التعريفي\" LIKE ?");
                    params.add(ch + "%");
                }
            }
            if (!chConds.isEmpty()) conds.add("(" + String.join(" OR ", chConds) + ")");
        }

        JSONArray rsArr = criteria.optJSONArray("rs_importer");
        if (rsArr != null && rsArr.length() > 0) {
            String rsCol = resolveRsColumn(db, tableName);
            List<String> ph = new ArrayList<>();
            for (int i = 0; i < rsArr.length(); i++) {
                String v = rsArr.optString(i, "").trim();
                if (!v.isEmpty()) {
                    ph.add("?");
                    params.add(v);
                }
            }
            if (!ph.isEmpty()) conds.add("TRIM(\"" + rsCol + "\") IN (" + String.join(",", ph) + ")");
        }

        String importer = criteria.optString("importer", "").trim();
        if (!importer.isEmpty()) {
            conds.add("\"المستورد\" LIKE ?");
            params.add("%" + importer + "%");
        }

        String appraiser = criteria.optString("appraiser", "").trim();
        if (!appraiser.isEmpty()) {
            conds.add("\"المصفي\" LIKE ?");
            params.add("%" + appraiser + "%");
        }

        JSONArray origins = criteria.optJSONArray("origin");
        if (origins != null && origins.length() > 0) {
            List<String> ph = new ArrayList<>();
            for (int i = 0; i < origins.length(); i++) {
                String v = origins.optString(i, "").trim().toUpperCase();
                if (!v.isEmpty()) {
                    ph.add("?");
                    params.add(v);
                }
            }
            if (!ph.isEmpty()) conds.add("UPPER(TRIM(\"المنشأ\")) IN (" + String.join(",", ph) + ")");
        }

        String center = criteria.optString("center", "").trim();
        if (!center.isEmpty()) {
            conds.add("TRIM(\"المركز\") = TRIM(?)");
            params.add(center);
        }

        return String.join(" AND ", conds);
    }

    @PluginMethod
    public void queryPage(PluginCall call) {
        SQLiteDatabase db = null;
        Cursor countCursor = null;
        Cursor dataCursor = null;
        try {
            JSONObject criteria = call.getData();
            int page = Math.max(1, criteria.optInt("page", 1));
            int pageSize = Math.max(1, Math.min(100, criteria.optInt("page_size", 50)));

            db = openDb();
            String t = resolveTableName(db);
            Set<String> cols = getExistingColumns(db, t);
            List<String> params = new ArrayList<>();
            String where = buildWhereClause(criteria, params, db, t);

            countCursor = db.rawQuery("SELECT COUNT(*) FROM \"" + t + "\" WHERE " + where, params.toArray(new String[0]));
            int totalRecords = countCursor.moveToFirst() ? countCursor.getInt(0) : 0;
            int totalPages = Math.max(1, (totalRecords + pageSize - 1) / pageSize);
            page = Math.min(page, totalPages);
            int offset = (page - 1) * pageSize;

            List<String> selectCols = Arrays.asList(
                "المخلص", "المصفي", "المستورد", "الوزن الصافي", "عدد الطرد", " الطرود",
                "الفئة", "البند التعريفي", "ر.ص", "الباركود", "الوحدات الاضافية",
                "عدد الوحدات السعرية", "المنشأ", "العملة", "القيمة بالاجنبي", "سعر الطن",
                "الماركة", "وصف البضاعه", "رقم البيان", "المركز", "id"
            );
            List<String> exprs = new ArrayList<>();
            for (String col : selectCols) {
                if (cols.contains(col)) exprs.add("\"" + col + "\"");
                else exprs.add("NULL AS \"" + col + "\"");
            }
            exprs.add("COALESCE(CASE WHEN typeof(\"تاريخ البيان\") = 'integer' THEN strftime('%Y-%m-%d', \"تاريخ البيان\", 'unixepoch') ELSE REPLACE(\"تاريخ البيان\", '/', '-') END, '') AS \"تاريخ البيان\"");

            List<String> pageParams = new ArrayList<>(params);
            pageParams.add(String.valueOf(pageSize));
            pageParams.add(String.valueOf(offset));

            String sql = "SELECT " + String.join(", ", exprs) + " FROM \"" + t + "\" WHERE " + where +
                         " ORDER BY \"تاريخ البيان\" DESC LIMIT ? OFFSET ?";
            dataCursor = db.rawQuery(sql, pageParams.toArray(new String[0]));

            JSArray rows = new JSArray();
            String[] colNames = dataCursor.getColumnNames();
            while (dataCursor.moveToNext()) {
                JSObject rowObj = new JSObject();
                for (int i = 0; i < colNames.length; i++) {
                    rowObj.put(colNames[i], dataCursor.isNull(i) ? null : dataCursor.getString(i));
                }
                rows.put(rowObj);
            }

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("results", rows);
            ret.put("total_records", totalRecords);
            ret.put("total_pages", totalPages);
            ret.put("current_page", page);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        } finally {
            if (countCursor != null) countCursor.close();
            if (dataCursor != null) dataCursor.close();
            if (db != null && db.isOpen()) db.close();
        }
    }

    @PluginMethod
    public void fetchBatch(PluginCall call) {
        SQLiteDatabase db = null;
        Cursor c = null;
        try {
            JSONObject criteria = call.getData();
            int offset = Math.max(0, criteria.optInt("offset", 0));
            int limit = Math.max(1, Math.min(EXPORT_BATCH_SIZE, criteria.optInt("limit", EXPORT_BATCH_SIZE)));
            JSONArray reqColsArr = criteria.optJSONArray("columns");

            db = openDb();
            String t = resolveTableName(db);
            Set<String> cols = getExistingColumns(db, t);
            List<String> params = new ArrayList<>();
            String where = buildWhereClause(criteria, params, db, t);

            List<String> targetCols = new ArrayList<>();
            if (reqColsArr != null && reqColsArr.length() > 0) {
                for (int i = 0; i < reqColsArr.length(); i++) {
                    String col = reqColsArr.optString(i, "");
                    if (!col.isEmpty() && !targetCols.contains(col)) targetCols.add(col);
                }
            } else {
                targetCols.addAll(Arrays.asList(
                    "المخلص", "المصفي", "المستورد", "الوزن الصافي", "عدد الطرد", " الطرود",
                    "الفئة", "البند التعريفي", "ر.ص", "الباركود", "الوحدات الاضافية",
                    "عدد الوحدات السعرية", "المنشأ", "العملة", "القيمة بالاجنبي", "سعر الطن",
                    "الماركة", "وصف البضاعه", "رقم البيان", "المركز", "id"
                ));
            }

            List<String> exprs = new ArrayList<>();
            for (String col : targetCols) {
                if ("تاريخ البيان".equals(col)) {
                    exprs.add("COALESCE(CASE WHEN typeof(\"تاريخ البيان\") = 'integer' THEN strftime('%Y-%m-%d', \"تاريخ البيان\", 'unixepoch') ELSE REPLACE(\"تاريخ البيان\", '/', '-') END, '') AS \"تاريخ البيان\"");
                } else if (cols.contains(col)) {
                    exprs.add("\"" + col + "\"");
                } else {
                    exprs.add("NULL AS \"" + col + "\"");
                }
            }

            List<String> batchParams = new ArrayList<>(params);
            batchParams.add(String.valueOf(limit));
            batchParams.add(String.valueOf(offset));

            String sql = "SELECT " + String.join(", ", exprs) + " FROM \"" + t + "\" WHERE " + where +
                         " ORDER BY \"تاريخ البيان\" DESC LIMIT ? OFFSET ?";
            c = db.rawQuery(sql, batchParams.toArray(new String[0]));

            JSArray rows = new JSArray();
            String[] cNames = c.getColumnNames();
            while (c.moveToNext()) {
                JSObject obj = new JSObject();
                for (int i = 0; i < cNames.length; i++) {
                    obj.put(cNames[i], c.isNull(i) ? null : c.getString(i));
                }
                rows.put(obj);
            }

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("rows", rows);
            ret.put("has_more", rows.length() == limit);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        } finally {
            if (c != null) c.close();
            if (db != null && db.isOpen()) db.close();
        }
    }

    @PluginMethod
    public void getRecordById(PluginCall call) {
        String id = call.getString("id", "");
        SQLiteDatabase db = null;
        Cursor c = null;
        try {
            db = openDb();
            String t = resolveTableName(db);
            c = db.rawQuery("SELECT * FROM \"" + t + "\" WHERE id = ? LIMIT 1", new String[]{id});
            JSObject ret = new JSObject();
            if (c.moveToFirst()) {
                JSObject rec = new JSObject();
                String[] names = c.getColumnNames();
                for (int i = 0; i < names.length; i++) {
                    rec.put(names[i], c.isNull(i) ? null : c.getString(i));
                }
                ret.put("success", true);
                ret.put("record", rec);
            } else {
                ret.put("success", false);
            }
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        } finally {
            if (c != null) c.close();
            if (db != null && db.isOpen()) db.close();
        }
    }

    @PluginMethod
    public void listDirectories(PluginCall call) {
        String reqPath = call.getString("path", "");
        File saveDir = new File(SAVE_DIR);
        if (!saveDir.exists()) saveDir.mkdirs();

        File curr = (reqPath != null && !reqPath.trim().isEmpty() && new File(reqPath).exists())
                ? new File(reqPath)
                : saveDir;
        File parent = curr.getParentFile();
        JSArray dirsArr = new JSArray();
        File[] children = curr.listFiles();
        if (children != null) {
            Arrays.sort(children, (a, b) -> a.getName().compareToIgnoreCase(b.getName()));
            for (File f : children) {
                if (f.isDirectory() && !f.getName().startsWith(".")) {
                    JSObject d = new JSObject();
                    d.put("name", f.getName());
                    d.put("path", f.getAbsolutePath());
                    dirsArr.put(d);
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("success", true);
        ret.put("current_path", curr.getAbsolutePath());
        ret.put("parent_path", parent != null ? parent.getAbsolutePath() : "");
        ret.put("dirs", dirsArr);
        call.resolve(ret);
    }

    @PluginMethod
    public void writeFileBytes(PluginCall call) {
        try {
            String targetDir = call.getString("target_dir", SAVE_DIR);
            String fileName = call.getString("file_name", "report.xlsx");
            String base64Content = call.getString("base64", "");
            File dir = new File(targetDir);
            if (!dir.exists()) dir.mkdirs();
            File outFile = new File(dir, fileName);
            byte[] bytes = android.util.Base64.decode(base64Content, android.util.Base64.DEFAULT);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("path", outFile.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        }
    }

    private PdfFont loadArabicPdfFont() throws Exception {
        File fontFile = new File(FONT_PATH);
        if (fontFile.exists()) {
            return PdfFontFactory.createFont(
                fontFile.getAbsolutePath(),
                PdfEncodings.IDENTITY_H,
                PdfFontFactory.EmbeddingStrategy.PREFER_EMBEDDED
            );
        }
        String[] fallbacks = {
            "/system/fonts/NotoNaskhArabic-Regular.ttf",
            "/system/fonts/DroidSansArabic.ttf"
        };
        for (String path : fallbacks) {
            File f = new File(path);
            if (f.exists()) {
                return PdfFontFactory.createFont(
                    f.getAbsolutePath(),
                    PdfEncodings.IDENTITY_H,
                    PdfFontFactory.EmbeddingStrategy.PREFER_EMBEDDED
                );
            }
        }
        return PdfFontFactory.createFont(StandardFonts.HELVETICA);
    }

    private Double parseDoubleNullable(String raw) {
        if (raw == null) return null;
        String s = raw.replace(",", "").replace("٬", "").trim();
        if (s.isEmpty() || "-".equals(s) || "None".equalsIgnoreCase(s) || "null".equalsIgnoreCase(s) || "nan".equalsIgnoreCase(s)) {
            return null;
        }
        try {
            return Double.parseDouble(s);
        } catch (Exception e) {
            return null;
        }
    }

    private double parseDoubleSafe(String raw) {
        Double d = parseDoubleNullable(raw);
        return d != null ? d : 0.0;
    }

    @PluginMethod
    public void generateArabicPdf(PluginCall call) {
        SQLiteDatabase db = null;
        Cursor c = null;
        try {
            JSONObject criteria = call.getData();
            String targetDir = call.getString("target_dir", SAVE_DIR);
            String fileName = call.getString("file_name", "customs_report.pdf");
            if (!fileName.toLowerCase().endsWith(".pdf")) {
                fileName = fileName + ".pdf";
            }

            File outDir = new File(targetDir);
            if (!outDir.exists()) outDir.mkdirs();
            File outFile = new File(outDir, fileName);

            db = openDb();
            String t = resolveTableName(db);
            Set<String> existingCols = getExistingColumns(db, t);
            List<String> params = new ArrayList<>();
            String where = buildWhereClause(criteria, params, db, t);

            List<String> exportCols = Arrays.asList(
                "المصفي", "المستورد", "الفئة", "عدد الطرد", "الوزن الصافي",
                "البند التعريفي", "ر.ص", "الباركود", "عدد الوحدات السعرية",
                "المنشأ", "العملة", "القيمة بالاجنبي", "سعر الطرد", "سعر الوحدة السعرية",
                "سعر الطن", "الماركة", "وصف البضاعه", "تاريخ البيان", "رقم البيان", "المركز"
            );

            List<String> exprs = new ArrayList<>();
            for (String col : exportCols) {
                if ("تاريخ البيان".equals(col)) {
                    exprs.add("COALESCE(CASE WHEN typeof(\"تاريخ البيان\") = 'integer' THEN strftime('%Y-%m-%d', \"تاريخ البيان\", 'unixepoch') ELSE REPLACE(\"تاريخ البيان\", '/', '-') END, '') AS \"تاريخ البيان\"");
                } else if ("سعر الوحدة السعرية".equals(col) || "سعر الطرد".equals(col)) {
                    exprs.add("NULL AS \"" + col + "\"");
                } else if (existingCols.contains(col)) {
                    exprs.add("\"" + col + "\"");
                } else {
                    exprs.add("NULL AS \"" + col + "\"");
                }
            }
            if (existingCols.contains(" الطرود")) {
                exprs.add("\" الطرود\"");
            }

            PdfWriter writer = new PdfWriter(outFile);
            PdfDocument pdfDoc = new PdfDocument(writer);
            PageSize landscapeA4 = PageSize.A4.rotate();
            Document doc = new Document(pdfDoc, landscapeA4);
            doc.setMargins(14, 14, 14, 14);
            doc.setBaseDirection(BaseDirection.RIGHT_TO_LEFT);

            PdfFont arFont = loadArabicPdfFont();
            doc.setFont(arFont);

            Paragraph title = new Paragraph("واجهة الاستعلام والبحث الجمركي الموحدة")
                .setFont(arFont)
                .setFontSize(10)
                .setBold()
                .setBaseDirection(BaseDirection.RIGHT_TO_LEFT)
                .setTextAlignment(TextAlignment.CENTER)
                .setMarginBottom(6);
            doc.add(title);

            float[] widths = new float[exportCols.size()];
            for (int i = 0; i < exportCols.size(); i++) {
                String col = exportCols.get(i);
                if ("وصف البضاعه".equals(col)) widths[i] = 2.6f;
                else if ("المستورد".equals(col)) widths[i] = 1.4f;
                else if ("المصفي".equals(col)) widths[i] = 1.2f;
                else widths[i] = 0.9f;
            }

            Table table = new Table(UnitValue.createPercentArray(widths)).useAllAvailableWidth();
            DeviceRgb headerBg = new DeviceRgb(32, 33, 36);
            DeviceRgb altBg = new DeviceRgb(246, 247, 248);

            for (String col : exportCols) {
                Cell hCell = new Cell()
                    .add(new Paragraph(col).setFont(arFont).setFontSize(6.5f).setBold().setFontColor(ColorConstants.WHITE))
                    .setBackgroundColor(headerBg)
                    .setTextAlignment(TextAlignment.CENTER)
                    .setPadding(2);
                table.addHeaderCell(hCell);
            }

            int offset = 0;
            int rowIndex = 0;
            while (true) {
                List<String> batchParams = new ArrayList<>(params);
                batchParams.add(String.valueOf(EXPORT_BATCH_SIZE));
                batchParams.add(String.valueOf(offset));

                String sql = "SELECT " + String.join(", ", exprs) + " FROM \"" + t + "\" WHERE " + where +
                             " ORDER BY \"تاريخ البيان\" DESC LIMIT ? OFFSET ?";
                c = db.rawQuery(sql, batchParams.toArray(new String[0]));
                int countInBatch = c.getCount();
                if (countInBatch == 0) {
                    c.close();
                    c = null;
                    break;
                }

                int idxForeign = c.getColumnIndex("القيمة بالاجنبي");
                int idxUnits = c.getColumnIndex("عدد الوحدات السعرية");
                int idxPkg = c.getColumnIndex("عدد الطرد");
                int idxFallbackPkg = c.getColumnIndex(" الطرود");

                while (c.moveToNext()) {
                    double foreignVal = parseDoubleSafe(idxForeign >= 0 && !c.isNull(idxForeign) ? c.getString(idxForeign) : null);
                    boolean hasForeign = idxForeign >= 0 && !c.isNull(idxForeign) && parseDoubleNullable(c.getString(idxForeign)) != null;

                    String pkgRaw = idxPkg >= 0 && !c.isNull(idxPkg) ? c.getString(idxPkg) : null;
                    Double pkgNum = parseDoubleNullable(pkgRaw);
                    if (pkgRaw == null || pkgRaw.trim().isEmpty() || "-".equals(pkgRaw.trim()) || (pkgNum != null && pkgNum == 0.0)) {
                        if (idxFallbackPkg >= 0 && !c.isNull(idxFallbackPkg)) {
                            String fb = c.getString(idxFallbackPkg).trim();
                            if (!fb.isEmpty() && !"-".equals(fb)) {
                                pkgRaw = fb;
                                pkgNum = parseDoubleNullable(fb);
                            }
                        }
                    }

                    Double unitsNum = (idxUnits >= 0 && !c.isNull(idxUnits)) ? parseDoubleNullable(c.getString(idxUnits)) : null;

                    String unitPriceStr = "-";
                    if (hasForeign && unitsNum != null && unitsNum != 0.0) {
                        unitPriceStr = String.format(Locale.US, "%,.2f", foreignVal / unitsNum);
                    }

                    String pkgPriceStr = "-";
                    if (hasForeign && pkgNum != null && pkgNum != 0.0) {
                        pkgPriceStr = String.format(Locale.US, "%,.2f", foreignVal / pkgNum);
                    }

                    DeviceRgb rowBg = (rowIndex % 2 == 1) ? altBg : null;
                    for (String col : exportCols) {
                        String valStr;
                        if ("سعر الوحدة السعرية".equals(col)) {
                            valStr = unitPriceStr;
                        } else if ("سعر الطرد".equals(col)) {
                            valStr = pkgPriceStr;
                        } else if ("عدد الطرد".equals(col)) {
                            valStr = (pkgRaw == null || pkgRaw.trim().isEmpty()) ? "-" : pkgRaw.trim();
                        } else {
                            int cIdx = c.getColumnIndex(col);
                            String raw = (cIdx >= 0 && !c.isNull(cIdx)) ? c.getString(cIdx) : null;
                            valStr = (raw == null || raw.trim().isEmpty() || "None".equalsIgnoreCase(raw.trim()) || "null".equalsIgnoreCase(raw.trim()))
                                ? "-"
                                : raw.trim();
                        }

                        Cell dCell = new Cell()
                            .add(new Paragraph(valStr).setFont(arFont).setFontSize(6f))
                            .setTextAlignment(TextAlignment.CENTER)
                            .setPadding(1.5f);
                        if (rowBg != null) dCell.setBackgroundColor(rowBg);
                        table.addCell(dCell);
                    }
                    rowIndex++;
                }

                c.close();
                c = null;
                if (countInBatch < EXPORT_BATCH_SIZE) break;
                offset += EXPORT_BATCH_SIZE;
            }

            doc.add(table);
            doc.close();

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("path", outFile.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        } finally {
            if (c != null) c.close();
            if (db != null && db.isOpen()) db.close();
        }
    }

    @PluginMethod
    public void readCountries(PluginCall call) {
        JSArray arr = new JSArray();
        File f = new File(COUNTRIES_PATH);
        if (f.exists()) {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    if (line.contains(" - ")) {
                        String[] parts = line.split(" - ", 2);
                        JSObject item = new JSObject();
                        item.put("ar", parts[0].trim());
                        item.put("en", parts[1].trim().toUpperCase());
                        arr.put(item);
                    }
                }
            } catch (Exception ignored) {
            }
        }
        JSObject ret = new JSObject();
        ret.put("success", true);
        ret.put("items", arr);
        call.resolve(ret);
    }

    @PluginMethod
    public void appendCountry(PluginCall call) {
        try {
            String ar = call.getString("ar", "").trim();
            String en = call.getString("en", "").trim().toUpperCase();
            File f = new File(COUNTRIES_PATH);
            if (f.getParentFile() != null && !f.getParentFile().exists()) f.getParentFile().mkdirs();
            try (OutputStreamWriter osw = new OutputStreamWriter(new FileOutputStream(f, true), StandardCharsets.UTF_8)) {
                osw.write(ar + " - " + en + "\n");
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        }
    }
}
