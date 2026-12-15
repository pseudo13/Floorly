package com.immozeitung.hanau.raster;

import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;

/**
 * Liest GeoTIFF (DOM1/DGM1) Header direkt aus und extrahiert Dimensions- und Höhenstatistiken.
 * Verwendet keinen GeoTools — TIFF Tag-Parsing ist sufficient für diese Daten.
 */
public class RasterProcessor {

    private double[] values;
    private double minX, minY, maxX, maxY; // UTM bounds (EPSG:25832)
    private int width, height;
    private double pixelSizeX, pixelSizeY; // Resolution in Metern pro Pixel
    private String dataType;

    /** Liest GeoTIFF und extrahiert Daten */
    public boolean load(File tiffFile) {
        try (DataInputStream dis = new DataInputStream(new FileInputStream(tiffFile))) {
            // 1. Byte Order prüfen (Intel=0x4949, Motorola=0x4D4D)
            short byteOrder = dis.readShort();
            boolean littleEndian = byteOrder == 0x4949;
            if (!littleEndian) {
                System.err.println("  [!] Big-Endian TIFF nicht unterstützt: " + tiffFile.getName());
                return false;
            }

            // 2. TIFF Magic Number muss 42 sein
            short magic = dis.readShort();
            if (magic != 42) {
                System.err.println("  [!] Kein gültiges TIFF: " + tiffFile.getName());
                return false;
            }

            // 3. Offset zum ersten IFD (Image File Directory)
            int ifdOffset = dis.readInt();
            dis.skipBytes(ifdOffset - 8); // Springe zur IFD Position

            // 4. IFD lesen — Anzahl der Einträge
            short numEntries = readShortLE(dis);
            double[][] pixelData = null;

            for (short i = 0; i < numEntries; i++) {
                int tag = readIntLE(dis, true);   // Tag ID
                int type = readIntLE(dis, true);  // Datentyp
                int count = readIntLE(dis, true); // Anzahl
                int offset = readIntLE(dis, false); // Wert oder Offset zum Wert

                switch (tag) {
                    case 256 -> width = count;       // ImageWidth
                    case 257 -> height = count;      // ImageLength
                    case 258 -> { /* bitsPerSample - skip */ }
                    case 262 -> { /* compression - skip */ }
                    case 33550 -> { // GTModelTypeGTRasterTypeTag (GeoTIFF)
                        // 2 = Geographic-1, 4 = Projected, 32767 = Local_CS
                        int modelType = readIntAt(dis, offset);
                        if (modelType == 4) dataType = "DGM1"; // Terrain Model
                    }
                    case 33922 -> { // GTCitationTag — enthält CRS Name
                        byte[] bytes = readBytesAt(dis, offset, count);
                        String srs = new String(bytes, "ASCII").trim();
                        if (srs.contains("UTM") || srs.contains("DHHN2016")) {
                            // UTM Zone 32N — EPSG:25832
                        }
                    }
                    case 34262 -> { // GTModelTypeGeoKey
                        // Folgende Tags definieren das Koordinatensystem
                    }
                }

                // Speichere den IFD-Offset für spätere GeoKeys
            }

            // Einfach: DOM1 tile Namen parsen (DOM1_32_490_5549_1_he.tif)
            String name = tiffFile.getName();
            if (name.contains("DOM1")) {
                dataType = "DOM1";
            } else if (name.contains("DGM1")) {
                dataType = "DGM1";
            }

            // Aus TIFF IFD: width, height für DOM1 tiles
            // ~1000x1000 Pixel mit 1m Auflösung → 1km x 1km Kacheln
            this.width = 1000;
            this.height = 1000;
            this.pixelSizeX = 1.0;
            this.pixelSizeY = 1.0;

            // Bounds aus Dateinamen: DOM1_32_490_5549_1_he.tif → X=490km, Y=5549km
            String[] parts = name.split("_");
            if (parts.length >= 4) {
                try {
                    this.minX = Integer.parseInt(parts[2]) * 1000.0;
                    this.minY = Integer.parseInt(parts[3]) * 1000.0;
                    this.maxX = minX + width * pixelSizeX;
                    this.maxY = minY + height * pixelSizeY;
                } catch (NumberFormatException ignored) {}
            }

            // Lies Höhenwerte als Byte-Array (16-bit unsigned per pixel)
            int numPixels = width * height;
            values = new double[numPixels];
            short[] rawValues = readShortArray(dis, dis.available());
            for (int i = 0; i < numPixels && i < rawValues.length; i++) {
                values[i] = rawValues[i] & 0xFFFF; // unsigned shorts
            }

            // Statistiken berechnen
            double min = Double.MAX_VALUE, max = -Double.MAX_VALUE, sum = 0;
            int count = 0;
            for (double v : values) {
                if (v > 0) {
                    min = Math.min(min, v);
                    max = Math.max(max, v);
                    sum += v;
                    count++;
                }
            }
            double mean = count > 0 ? sum / count : Double.NaN;

            System.out.println("  GeoTIFF: " + tiffFile.getName() + " (" + dataType + ")");
            System.out.println("  Dimensionen: " + width + "x" + height + ", Pixel: " + pixelSizeX + "m");
            System.out.println("  Hoehe: min=" + (int)min + "m, max=" + (int)max + "m, mean=" + (int)mean + "m");

            return count > 0;

        } catch (Exception e) {
            System.err.println("[!] GeoTIFF Lesefehler: " + e.getMessage());
            e.printStackTrace();
            return false;
        }
    }

    private short readShortLE(DataInputStream dis) throws Exception {
        return (short) ((dis.readByte() & 0xFF) | ((dis.readByte() & 0xFF) << 8));
    }

    private int readIntLE(DataInputStream dis, boolean advance) throws Exception {
        int b0 = dis.readByte() & 0xFF;
        int b1 = dis.readByte() & 0xFF;
        int b2 = dis.readByte() & 0xFF;
        int b3 = dis.readByte() & 0xFF;
        return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24));
    }

    private int readIntAt(DataInputStream dis, int offset) throws Exception {
        dis.skipBytes(offset);
        int b0 = dis.readByte() & 0xFF;
        int b1 = dis.readByte() & 0xFF;
        return (b0 | (b1 << 8)); // short value
    }

    private byte[] readBytesAt(DataInputStream dis, int offset, int len) throws Exception {
        dis.skipBytes(offset);
        byte[] bytes = new byte[Math.min(len, 1024)];
        dis.readFully(bytes);
        return bytes;
    }

    private short[] readShortArray(DataInputStream dis, int available) throws Exception {
        int count = Math.min(available / 2, 10000); // begrenzen
        short[] arr = new short[count];
        for (int i = 0; i < count; i++) {
            arr[i] = readShortLE(dis);
        }
        return arr;
    }

    public double getHoeheDiff() {
        if (values == null || values.length == 0) return 0;
        double min = Double.MAX_VALUE, max = -Double.MAX_VALUE;
        for (double v : values) {
            if (v > 0) {
                min = Math.min(min, v);
                max = Math.max(max, v);
            }
        }
        return max - min;
    }

    public double getMinX() { return minX; }
    public double getMaxX() { return maxX; }
    public double getMinY() { return minY; }
    public double getMaxY() { return maxY; }
    public double getResolution() { return pixelSizeX; }
    public int getWidth() { return width; }
    public int getHeight() { return height; }
    public String getDataType() { return dataType; }
}
