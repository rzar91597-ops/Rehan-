package com.jarvis.personalai;

import android.Manifest;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.CallLog;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.telephony.SmsManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(
    name = "JarvisPhone",
    permissions = {
        @Permission(
            alias = "phone_suite",
            strings = {
                Manifest.permission.READ_CALL_LOG,
                Manifest.permission.READ_CONTACTS,
                Manifest.permission.CALL_PHONE,
                Manifest.permission.SEND_SMS
            }
        )
    }
)
public class JarvisPhonePlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void requestPhonePermissions(PluginCall call) {
        if (hasAllPhonePermissions()) {
            call.resolve(buildStatusObject());
            return;
        }
        requestPermissionForAlias("phone_suite", call, "phonePermissionsCallback");
    }

    @PermissionCallback
    private void phonePermissionsCallback(PluginCall call) {
        if (call == null) {
            return;
        }
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void getCallLog(PluginCall call) {
        Context context = getContext();
        if (!isPermissionGranted(Manifest.permission.READ_CALL_LOG)) {
            JSObject res = new JSObject();
            res.put("granted", false);
            res.put("entries", new JSArray());
            call.resolve(res);
            return;
        }

        Integer rawLimit = call.getInt("limit", 60);
        int limit = Math.max(1, Math.min(200, rawLimit != null ? rawLimit : 60));
        JSArray entries = new JSArray();

        String[] projection = new String[] {
            CallLog.Calls._ID,
            CallLog.Calls.NUMBER,
            CallLog.Calls.CACHED_NAME,
            CallLog.Calls.TYPE,
            CallLog.Calls.DATE,
            CallLog.Calls.DURATION
        };

        Cursor cursor = null;
        try {
            ContentResolver resolver = context.getContentResolver();
            cursor = resolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                null,
                null,
                CallLog.Calls.DATE + " DESC"
            );

            if (cursor != null) {
                int idIdx = cursor.getColumnIndex(CallLog.Calls._ID);
                int numberIdx = cursor.getColumnIndex(CallLog.Calls.NUMBER);
                int nameIdx = cursor.getColumnIndex(CallLog.Calls.CACHED_NAME);
                int typeIdx = cursor.getColumnIndex(CallLog.Calls.TYPE);
                int dateIdx = cursor.getColumnIndex(CallLog.Calls.DATE);
                int durIdx = cursor.getColumnIndex(CallLog.Calls.DURATION);

                int count = 0;
                while (cursor.moveToNext() && count < limit) {
                    String rawNumber = numberIdx >= 0 ? cursor.getString(numberIdx) : "";
                    String cleanPhone = sanitizePhoneKeepPlus(rawNumber);
                    if (cleanPhone.isEmpty()) {
                        continue;
                    }
                    String cachedName = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                    String displayName = (cachedName != null && !cachedName.trim().isEmpty())
                        ? cachedName.trim()
                        : rawNumber.trim();
                    int rawType = typeIdx >= 0 ? cursor.getInt(typeIdx) : 0;
                    long timestamp = dateIdx >= 0 ? cursor.getLong(dateIdx) : System.currentTimeMillis();
                    int durationSec = durIdx >= 0 ? cursor.getInt(durIdx) : 0;
                    String rowId = idIdx >= 0 ? cursor.getString(idIdx) : String.valueOf(timestamp);

                    JSObject item = new JSObject();
                    item.put("id", "devlog_" + rowId);
                    item.put("contactName", displayName);
                    item.put("phone", cleanPhone);
                    item.put("callType", mapCallType(rawType));
                    item.put("durationSec", Math.max(0, durationSec));
                    item.put("timestamp", timestamp);
                    item.put("initiatedBy", rawType == CallLog.Calls.OUTGOING_TYPE ? "manual" : "device");
                    item.put("source", "device_call_log");
                    entries.put(item);
                    count++;
                }
            }
        } catch (SecurityException se) {
            JSObject res = new JSObject();
            res.put("granted", false);
            res.put("entries", new JSArray());
            res.put("error", se.getMessage());
            call.resolve(res);
            return;
        } catch (Exception e) {
            call.reject("Unable to read call log: " + e.getMessage());
            return;
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }

        JSObject res = new JSObject();
        res.put("granted", true);
        res.put("entries", entries);
        call.resolve(res);
    }

    @PluginMethod
    public void getDeviceContacts(PluginCall call) {
        Context context = getContext();
        if (!isPermissionGranted(Manifest.permission.READ_CONTACTS)) {
            JSObject res = new JSObject();
            res.put("granted", false);
            res.put("contacts", new JSArray());
            call.resolve(res);
            return;
        }

        Integer rawLimit = call.getInt("limit", 1000);
        int limit = Math.max(1, Math.min(2000, rawLimit != null ? rawLimit : 1000));
        JSArray contacts = new JSArray();
        Set<String> seenNumbers = new HashSet<>();

        String[] projection = new String[] {
            ContactsContract.CommonDataKinds.Phone._ID,
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER,
            ContactsContract.CommonDataKinds.Phone.TYPE
        };

        Cursor cursor = null;
        try {
            ContentResolver resolver = context.getContentResolver();
            cursor = resolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                projection,
                null,
                null,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
            );

            if (cursor != null) {
                int idIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone._ID);
                int nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                int numberIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                int typeIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.TYPE);

                while (cursor.moveToNext() && contacts.length() < limit) {
                    String rawPhone = numberIdx >= 0 ? cursor.getString(numberIdx) : "";
                    String cleanPhone = sanitizePhoneKeepPlus(rawPhone);
                    if (cleanPhone.length() < 3) {
                        continue;
                    }
                    String dedupeKey = cleanPhone.replaceAll("\\D", "");
                    if (dedupeKey.length() >= 10) {
                        dedupeKey = dedupeKey.substring(dedupeKey.length() - 10);
                    }
                    if (seenNumbers.contains(dedupeKey)) {
                        continue;
                    }
                    seenNumbers.add(dedupeKey);

                    String name = nameIdx >= 0 ? cursor.getString(nameIdx) : "";
                    if (name == null || name.trim().isEmpty()) {
                        name = cleanPhone;
                    }
                    int phoneType = typeIdx >= 0 ? cursor.getInt(typeIdx) : ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE;
                    String id = idIdx >= 0 ? cursor.getString(idIdx) : dedupeKey;

                    JSObject item = new JSObject();
                    item.put("id", "devcontact_" + id);
                    item.put("name", name.trim());
                    item.put("phone", cleanPhone);
                    item.put("relation", mapPhoneLabel(phoneType));
                    item.put("source", "device");
                    contacts.put(item);
                }
            }
        } catch (SecurityException se) {
            JSObject res = new JSObject();
            res.put("granted", false);
            res.put("contacts", new JSArray());
            res.put("error", se.getMessage());
            call.resolve(res);
            return;
        } catch (Exception e) {
            call.reject("Unable to read device contacts: " + e.getMessage());
            return;
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }

        JSObject res = new JSObject();
        res.put("granted", true);
        res.put("contacts", contacts);
        call.resolve(res);
    }

    @PluginMethod
    public void placeCall(PluginCall call) {
        Context context = getContext();
        String rawPhone = call.getString("phone", "");
        String cleanPhone = sanitizeDialablePhone(rawPhone);
        if (cleanPhone.isEmpty()) {
            call.reject("Phone number is required.");
            return;
        }

        Uri telUri = Uri.parse("tel:" + Uri.encode(cleanPhone, "+"));
        boolean canDirectCall = isPermissionGranted(Manifest.permission.CALL_PHONE);

        if (canDirectCall) {
            try {
                Intent directIntent = new Intent(Intent.ACTION_CALL, telUri);
                directIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(directIntent);

                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("mode", "direct_call");
                res.put("phone", cleanPhone);
                call.resolve(res);
                return;
            } catch (Exception ignored) {
                // Fall back to dialer if OEM blocks direct ACTION_CALL
            }
        }

        try {
            Intent dialIntent = new Intent(Intent.ACTION_DIAL, telUri);
            dialIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(dialIntent);

            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("mode", "dialer");
            res.put("phone", cleanPhone);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Unable to open phone dialer: " + e.getMessage());
        }
    }

    @PluginMethod
    public void sendSms(PluginCall call) {
        Context context = getContext();
        String rawPhone = call.getString("phone", "");
        String message = call.getString("message", "");
        boolean preferDirect = Boolean.TRUE.equals(call.getBoolean("direct", true));

        String cleanPhone = sanitizePhoneKeepPlus(rawPhone);
        if (cleanPhone.isEmpty()) {
            call.reject("Phone number is required for SMS.");
            return;
        }

        String trimmedMsg = message != null ? message.trim() : "";
        if (preferDirect && !trimmedMsg.isEmpty() && isPermissionGranted(Manifest.permission.SEND_SMS)) {
            try {
                SmsManager smsManager = getSmsManagerCompat(context);
                if (smsManager != null) {
                    ArrayList<String> parts = smsManager.divideMessage(trimmedMsg);
                    if (parts != null && parts.size() > 1) {
                        smsManager.sendMultipartTextMessage(cleanPhone, null, parts, null, null);
                    } else {
                        smsManager.sendTextMessage(cleanPhone, null, trimmedMsg, null, null);
                    }
                    JSObject res = new JSObject();
                    res.put("ok", true);
                    res.put("mode", "direct_sms");
                    res.put("phone", cleanPhone);
                    call.resolve(res);
                    return;
                }
            } catch (Exception ignored) {
                // Fall back to SMS composer app if carrier/dual-SIM throws
            }
        }

        try {
            Intent smsIntent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + cleanPhone));
            if (!trimmedMsg.isEmpty()) {
                smsIntent.putExtra("sms_body", trimmedMsg);
            }
            smsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(smsIntent);

            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("mode", "sms_composer");
            res.put("phone", cleanPhone);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Unable to launch SMS app: " + e.getMessage());
        }
    }

    @PluginMethod
    public void sendWhatsApp(PluginCall call) {
        Context context = getContext();
        String phoneDigits = call.getString("phone", "");
        String cleanDigits = phoneDigits != null ? phoneDigits.replaceAll("\\D", "") : "";
        String message = call.getString("message", "");
        String trimmedMsg = message != null ? message.trim() : "";

        StringBuilder uriBuilder = new StringBuilder("https://api.whatsapp.com/send");
        boolean hasQuery = false;
        if (!cleanDigits.isEmpty()) {
            uriBuilder.append("?phone=").append(Uri.encode(cleanDigits));
            hasQuery = true;
        }
        if (!trimmedMsg.isEmpty()) {
            uriBuilder.append(hasQuery ? "&" : "?").append("text=").append(Uri.encode(trimmedMsg));
        }

        Uri waUri = Uri.parse(uriBuilder.toString());
        String waPackage = resolveInstalledWhatsAppPackage(context);

        if (waPackage != null) {
            try {
                Intent waIntent = new Intent(Intent.ACTION_VIEW, waUri);
                waIntent.setPackage(waPackage);
                waIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(waIntent);

                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("mode", "whatsapp_app");
                res.put("packageName", waPackage);
                call.resolve(res);
                return;
            } catch (Exception ignored) {
                // Fall back to scheme or browser URL
            }
        }

        try {
            Intent fallbackIntent = new Intent(Intent.ACTION_VIEW, waUri);
            fallbackIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(fallbackIntent);

            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("mode", "whatsapp_web");
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Unable to launch WhatsApp: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Context context = getContext();
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", context.getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            JSObject res = new JSObject();
            res.put("ok", true);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Unable to open app settings: " + e.getMessage());
        }
    }

    @SuppressWarnings("deprecation")
    private SmsManager getSmsManagerCompat(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return context.getSystemService(SmsManager.class);
        }
        return SmsManager.getDefault();
    }

    private String resolveInstalledWhatsAppPackage(Context context) {
        PackageManager pm = context.getPackageManager();
        String[] candidates = new String[] { "com.whatsapp", "com.whatsapp.w4b" };
        for (String pkg : candidates) {
            try {
                pm.getPackageInfo(pkg, 0);
                return pkg;
            } catch (Exception ignored) {
                // Not installed
            }
        }
        return null;
    }

    private JSObject buildStatusObject() {
        JSObject status = new JSObject();
        status.put("readCallLog", isPermissionGranted(Manifest.permission.READ_CALL_LOG));
        status.put("readContacts", isPermissionGranted(Manifest.permission.READ_CONTACTS));
        status.put("callPhone", isPermissionGranted(Manifest.permission.CALL_PHONE));
        status.put("sendSms", isPermissionGranted(Manifest.permission.SEND_SMS));
        status.put("whatsappInstalled", resolveInstalledWhatsAppPackage(getContext()) != null);
        return status;
    }

    private boolean hasAllPhonePermissions() {
        return isPermissionGranted(Manifest.permission.READ_CALL_LOG)
            && isPermissionGranted(Manifest.permission.READ_CONTACTS)
            && isPermissionGranted(Manifest.permission.CALL_PHONE)
            && isPermissionGranted(Manifest.permission.SEND_SMS);
    }

    private boolean isPermissionGranted(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission)
            == PackageManager.PERMISSION_GRANTED;
    }

    private String mapCallType(int rawType) {
        switch (rawType) {
            case CallLog.Calls.INCOMING_TYPE:
                return "incoming";
            case CallLog.Calls.OUTGOING_TYPE:
                return "outgoing";
            case CallLog.Calls.MISSED_TYPE:
                return "missed";
            case CallLog.Calls.REJECTED_TYPE:
            case CallLog.Calls.BLOCKED_TYPE:
                return "rejected";
            default:
                return "unknown";
        }
    }

    private String mapPhoneLabel(int type) {
        switch (type) {
            case ContactsContract.CommonDataKinds.Phone.TYPE_HOME:
                return "Home";
            case ContactsContract.CommonDataKinds.Phone.TYPE_WORK:
                return "Work";
            case ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE:
                return "Mobile";
            default:
                return "Phone";
        }
    }

    private String sanitizePhoneKeepPlus(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("[^\\d+]", "");
    }

    private String sanitizeDialablePhone(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("[^\\d+*#]", "");
    }
}
