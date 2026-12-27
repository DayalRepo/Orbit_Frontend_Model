package com.orbit.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import org.junit.Test;

public class ExampleUnitTest {
    @Test
    public void mainActivityPackageMatchesProduction() {
        Package pkg = MainActivity.class.getPackage();
        assertNotNull(pkg);
        assertEquals("com.orbit.app", pkg.getName());
    }
}
