// Le agrega a java.util.regex.Pattern una línea que anota cada patrón: así se sabe cuáles usa Nexa de verdad. Uso: Haz <carpeta>
import jdk.internal.org.objectweb.asm.*; import java.nio.file.*;
public class Haz { public static void main(String[] a) throws Exception {
 byte[] b = Object.class.getModule().getResourceAsStream("java/util/regex/Pattern.class").readAllBytes(); ClassReader r = new ClassReader(b); ClassWriter w = new ClassWriter(r, 0);
 r.accept(new ClassVisitor(Opcodes.ASM8, w) { public MethodVisitor visitMethod(int ac, String n, String d, String s, String[] e) { MethodVisitor m = super.visitMethod(ac, n, d, s, e);
  if (!n.equals("<init>") || !d.equals("(Ljava/lang/String;I)V")) return m;
  return new MethodVisitor(Opcodes.ASM8, m) { public void visitInsn(int o) { if (o == Opcodes.RETURN) { visitVarInsn(Opcodes.ALOAD, 1); visitVarInsn(Opcodes.ILOAD, 2); visitMethodInsn(Opcodes.INVOKESTATIC, "java/util/regex/RxLog", "log", "(Ljava/lang/String;I)V", false); } super.visitInsn(o); } }; } }, 0);
 Files.write(Paths.get(a[0], "java/util/regex/Pattern.class"), w.toByteArray()); } }
