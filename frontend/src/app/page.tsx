'use client';

import Link from 'next/link';
import { Box, Button, Paper, Typography } from '@mui/material';
import Layout from '../components/Layout';

const TOOLS = [
  {
    title: 'EasyTools Chat',
    description: 'Real-time E2E encrypted WhatsApp-style chat with Phone+OTP, Guest rooms, voice notes & media.',
    href: '/chat',
  },
  {
    title: 'Age Calculator',
    description: 'Calculate your exact age from your date of birth.',
    href: '/calculators/age',
  },
  {
    title: 'Percentage Calculator',
    description: 'Calculate percentages, increases, and decreases.',
    href: '/calculators/percentage',
  },
];

export default function Home() {
  return (
    <Layout>
      <Typography variant="h4" fontWeight="bold" gutterBottom>
        EasyTools Dashboard
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' }, gap: 3, mt: 2 }}>
        {TOOLS.map((tool) => (
          <Paper key={tool.href} elevation={2} sx={{ p: 3, borderRadius: 2, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 2 }}>
            <Box>
              <Typography variant="h6" fontWeight="bold" gutterBottom>
                {tool.title}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {tool.description}
              </Typography>
            </Box>
            <Button component={Link} href={tool.href} variant="contained" sx={{ alignSelf: 'flex-start' }}>
              Open Tool
            </Button>
          </Paper>
        ))}
      </Box>
    </Layout>
  );
}
