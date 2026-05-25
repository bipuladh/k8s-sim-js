import { Controller, Get, Res } from '@nestjs/common';
import { Response } from 'express';

const OPENSHIFT_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <circle cx="50" cy="50" r="45" fill="#ee0000" opacity="0.9"/>
  <text x="50" y="58" font-size="24" fill="white" text-anchor="middle" font-weight="bold">OC</text>
</svg>`;

@Controller('static')
export class StaticController {
  @Get('assets/public/imgs/openshift-logo.svg')
  getOpenshiftLogo(@Res() res: Response) {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(OPENSHIFT_LOGO_SVG);
  }
}
